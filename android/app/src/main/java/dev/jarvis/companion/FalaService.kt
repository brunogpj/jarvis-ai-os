package dev.jarvis.companion

import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import android.os.IBinder
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/**
 * Toca a fala. Duas formas, a mesma da macro Falar:
 *  - audio_url: áudio sintetizado na nuvem (baixado do Drive), tocado por MediaPlayer;
 *  - texto + local: voz do próprio celular (TextToSpeech).
 *
 * CANAL DE ALARME, de propósito: medido por ADB em 28/09, o canal de música cai numa saída DIRECT do Android, fora do
 * mixer onde o Xiaomi aplica o reforço do alto-falante, e fica quase inaudível. O alarme usa o mixer e sai alto (e toca
 * mesmo no silencioso). Como o alarme tem volume próprio, ele é igualado ao da mídia durante a fala e depois restaurado.
 *
 * Uma fala por vez: ordens que chegam juntas esperam a anterior acabar (fila de uma thread só).
 */
/**
 * Em que pé está a CONVERSA em andamento, para a tela "Ouvindo" mostrar o orbe pensando e falando (0.12.0). Só vale para conversas por voz ou
 * atalho (o serviço recebe `pergunta`); ordens de fala do servidor não mexem aqui. A tela marca PENSANDO ao enviar e o serviço atualiza.
 */
object FalaEstado {
    const val OCIOSO = 0
    const val PENSANDO = 1
    const val FALANDO = 2
    @Volatile var fase = OCIOSO
    @Volatile var texto = ""            // a resposta, quando já existe
    @Volatile var premium = false       // resposta longa: o áudio chega depois, pela voz premium do servidor
}

class FalaService : Service() {
    companion object {
        const val PITCH_JARVIS = 0.88f      // 1.0 é o normal; mais grave que a voz padrão
        const val RITMO_JARVIS = 0.95f
        fun pitchPadrao(genero: String) = if (genero == "f") 0.85f else PITCH_JARVIS      // feminina: 0.85 = 222 Hz, a Zephyr tem 219
        fun ritmoPadrao(genero: String) = if (genero == "f") 1.22f else RITMO_JARVIS
    }

    private val fila = Executors.newSingleThreadExecutor()
    private val pendentes = AtomicInteger(0)

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        iniciarEmPrimeiroPlano(intent?.getBooleanExtra("leitura", false) == true)
        val i = intent ?: run { stopSelf(); return START_NOT_STICKY }
        if (i.getBooleanExtra("parar", false)) { Leitura.parar(); if (pendentes.get() == 0) stopSelf(); return START_NOT_STICKY }
        if (!i.getBooleanExtra("leitura", false)) Leitura.parar()      // um lembrete ou uma resposta não pode esperar um capítulo inteiro acabar
        pendentes.incrementAndGet()
        fila.execute {
            try { tocar(i) }
            catch (e: Throwable) { Config.evento(this, "fala: erro inesperado (${e.javaClass.simpleName}: ${(e.message ?: "").take(80)})") }   // uma exceção aqui derrubava o app inteiro
            finally { if (pendentes.decrementAndGet() == 0) stopSelf() }
        }
        return START_NOT_STICKY
    }

    private fun iniciarEmPrimeiroPlano(leitura: Boolean) {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(NotificationChannel("fala", "Fala do Jarvis", NotificationManager.IMPORTANCE_LOW))
        val n = Notification.Builder(this, "fala")
            .setSmallIcon(android.R.drawable.ic_lock_silent_mode_off)
            .setContentTitle("Jarvis falando")
            .apply { if (leitura) addAction(Notification.Action.Builder(null, "Parar leitura", android.app.PendingIntent.getService(this@FalaService, 43, Intent(this@FalaService, FalaService::class.java).putExtra("parar", true),
                android.app.PendingIntent.FLAG_IMMUTABLE or android.app.PendingIntent.FLAG_UPDATE_CURRENT)).build()) }
            .build()
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        else startForeground(1, n)
    }

    private val atributos: AudioAttributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()

    /** Ouvir de novo (0.13.0): toca o áudio guardado da última fala; sem áudio, fala o texto guardado (ou o `texto` pedido) pela voz do celular. */
    private fun repetir(i: Intent) {
        val pedido = i.getStringExtra("texto") ?: ""
        if (i.getBooleanExtra("leitura", false)) { ler(pedido, i.getLongExtra("vez", 0)); return }
        val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val alarmeAntes = am.getStreamVolume(AudioManager.STREAM_ALARM)
        FalaEstado.fase = FalaEstado.FALANDO
        try {
            igualarVolumeDoAlarme(am)
            val arq = if (pedido.isBlank()) UltimaFala.arquivo(this) else null
            if (arq != null) {
                Config.evento(this, "fala repetida: áudio guardado")
                tocarArquivo(arq)
            } else {
                val t = pedido.ifBlank { UltimaFala.texto(this) }
                if (t.isBlank()) { Config.evento(this, "fala repetida: nada guardado"); falarComTts("Ainda não tenho uma fala para repetir.") }
                else {
                    val voz = if (i.getBooleanExtra("jarvis", false)) Conversa.audioDoJarvis(this, t) else null
                    Config.evento(this, "fala repetida: texto pela voz do " + if (voz != null) "Jarvis" else "celular")
                    try { if (voz != null) tocarArquivo(voz) else falarComTts(t) } finally { voz?.delete() }
                }
            }
        } catch (e: Exception) {
            Config.evento(this, "fala repetida falhou: ${e.message}")
        } finally {
            if (!FalaEstado.premium) FalaEstado.fase = FalaEstado.OCIOSO
            try { am.setStreamVolume(AudioManager.STREAM_ALARM, alarmeAntes, 0) } catch (e: Exception) { }
        }
    }

    private fun tocar(i: Intent) {
        val id = i.getStringExtra("id") ?: return
        if (i.getBooleanExtra("repetir", false)) { repetir(i); return }
        var texto = i.getStringExtra("texto") ?: ""
        val audioUrl = i.getStringExtra("audio_url") ?: ""
        // Conversa por toque: pergunta ao Jarvis e fala a resposta pelo celular. Sem ack: não há ordem do servidor a confirmar.
        val pergunta = i.getStringExtra("pergunta")
        if (pergunta != null) {
            FalaEstado.fase = FalaEstado.PENSANDO; FalaEstado.premium = false; FalaEstado.texto = ""
            val t0 = System.currentTimeMillis()
            val rid0 = i.getStringExtra("rid") ?: id.removePrefix("c")
            val partes = try { Conversa.dividir(pergunta) } catch (e: Exception) { listOf(pergunta) }      // dividir nunca derruba a conversa
            if (partes.size == 1) {
                texto = Conversa.perguntar(this, pergunta, rid0)
            } else {
                // um pedido por vez, cada um com o SEU rid (rid0 × 10 + posição: numérico e longo, como o servidor exige)
                Config.evento(this, "conversa: pedido dividido em ${partes.size} perguntas")
                // EM PARALELO (0.5.4): as perguntas são independentes e cada uma tem o seu rid, então saem juntas; a ordem das respostas
                // segue a ordem em que foram faladas. Antes eram em fila: 4 perguntas levavam 28 s.
                val pool = Executors.newFixedThreadPool(partes.size)
                val rs = try {
                    partes.mapIndexed { k, p -> pool.submit<Conversa.Resposta> { Conversa.perguntarR(this, p, (rid0.toLong() * 10 + k).toString()) } }
                        .map { it.get() }
                } finally { pool.shutdown() }
                texto = rs.joinToString(" ") { it.texto.trim().let { r -> if (r.endsWith(".") || r.endsWith("?") || r.endsWith("!")) r else "$r." } }
                Conversa.respostaReal = rs.any { it.real }; Conversa.respostaPrivada = rs.any { it.privada }
            }
            Config.evento(this, "conversa: resposta de ${texto.length} caracteres em ${(System.currentTimeMillis() - t0) / 1000} s")
            Config.estado(this).edit().putString("ultima_resposta", texto.take(600)).apply()
            Historico.add(this, false, texto, vozDoJarvis = Conversa.respostaReal && !Conversa.respostaPrivada)
            FalaEstado.texto = texto
            FalaEstado.fase = FalaEstado.FALANDO
        }
        val local = i.getBooleanExtra("local", false) || pergunta != null
        val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val alarmeAntes = am.getStreamVolume(AudioManager.STREAM_ALARM)
        try {
            igualarVolumeDoAlarme(am)
            if (audioUrl.isNotBlank() && !local) {
                val arq = baixar(audioUrl, id)
                try {
                    AckQueue.enviar(this, id, "tocando")
                    tocarArquivo(arq)
                    if (!id.startsWith("t")) UltimaFala.registrar(this, texto, arq)        // guarda o áudio para ouvir de novo (amostras "t…" não entram)
                } finally { arq.delete() }
            } else if (texto.isNotBlank()) {
                val privada = pergunta != null && (Conversa.respostaPrivada || !Conversa.respostaReal)
                val voz = if (Conversa.usaVozDoJarvis(id, privada)) Conversa.audioDoJarvis(this, texto) else null
                if (pergunta == null) AckQueue.enviar(this, id, "tocando")
                try {
                    if (voz != null) tocarArquivo(voz) else falarComTts(texto)
                    if (!id.startsWith("t")) UltimaFala.registrar(this, texto, voz)
                } finally { voz?.delete() }
            } else {
                throw IllegalStateException("ordem sem áudio e sem texto")
            }
            Config.evento(this, "fala concluída ($id)")
            if (pergunta == null) AckQueue.enviar(this, id, "concluido")
        } catch (e: Exception) {
            Config.evento(this, "fala falhou ($id): ${e.message}")
            if (pergunta == null) AckQueue.enviar(this, id, "erro", (e.message ?: e.javaClass.simpleName).take(150))
        } finally {
            if (pergunta != null && !FalaEstado.premium) FalaEstado.fase = FalaEstado.OCIOSO
            try { am.setStreamVolume(AudioManager.STREAM_ALARM, alarmeAntes, 0) } catch (e: Exception) { }
        }
    }

    /** Falar v7 da macro: o volume do alarme acompanha o da mídia, para a fala não sair mais baixa nem mais alta que o resto. */
    private fun igualarVolumeDoAlarme(am: AudioManager) {
        try {
            val musica = am.getStreamVolume(AudioManager.STREAM_MUSIC).toFloat() / am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
            val alvo = Math.max(1, Math.round(musica * am.getStreamMaxVolume(AudioManager.STREAM_ALARM)))
            am.setStreamVolume(AudioManager.STREAM_ALARM, alvo, 0)
        } catch (e: Exception) { /* modo Não perturbe pode recusar; toca no volume atual */ }
    }

    /** Baixa o áudio do Drive. Recusa página HTML (link sem permissão devolve a tela de login, não áudio). */
    private fun baixar(url: String, id: String): File {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 15000; c.readTimeout = 30000; c.instanceFollowRedirects = true
        try {
            if (c.responseCode !in 200..299) throw IllegalStateException("download HTTP ${c.responseCode}")
            val tipo = (c.contentType ?: "").lowercase()
            if (tipo.startsWith("text/")) throw IllegalStateException("o link devolveu texto/HTML, não áudio")
            val arq = File(cacheDir, "fala-$id.bin")
            var total = 0L
            c.inputStream.use { ent -> arq.outputStream().use { sai ->
                val buf = ByteArray(16384)
                while (true) {
                    val n = ent.read(buf); if (n < 0) break
                    total += n; if (total > 40L * 1024 * 1024) throw IllegalStateException("áudio grande demais")
                    sai.write(buf, 0, n)
                }
            } }
            if (total < 200) throw IllegalStateException("áudio vazio ($total bytes)")
            return arq
        } finally { c.disconnect() }
    }

    private fun tocarArquivo(arq: File) {
        val fim = CountDownLatch(1)
        var erro: String? = null
        val mp = MediaPlayer()
        try {
            mp.setAudioAttributes(atributos)
            mp.setDataSource(arq.absolutePath)
            mp.setOnCompletionListener { fim.countDown() }
            mp.setOnErrorListener { _, what, extra -> erro = "MediaPlayer erro $what/$extra"; fim.countDown(); true }
            mp.prepare()
            mp.start()
            if (!fim.await(180, TimeUnit.SECONDS)) erro = "tempo esgotado tocando o áudio"
        } finally { try { mp.release() } catch (e: Exception) { } }
        erro?.let { throw IllegalStateException(it) }
    }

    /**
     * Aproxima a voz do celular da do Jarvis (Gemini "Iapetus": masculina, grave, séria). O Android não informa o gênero das vozes;
     * as do Google com sufixo "ptd" e "pte" em pt-BR são as masculinas, então entram primeiro. Grave um pouco (pitch) e fala um
     * pouco mais devagar, como o narrador. A voz escolhida fica registrada para conferir de ouvido e trocar se não agradar.
     */
    // Feminina (23/12): acompanha a "Zephyr" da nuvem; a mesma frase levou 12,9 s aqui e 10 s lá, daí o ritmo 1.22.
    private fun ajustarVoz(t: TextToSpeech) = ajustarVozCelular(this, t)

    /** Leitura longa (capítulo da Bíblia, 0.25.1): vai até o fim, com Parar. Antes a fala era cortada em 2 minutos. */
    private fun ler(texto: String, vez: Long) {
        if (vez != Leitura.vez) return                     // pediram para parar antes de ela começar
        val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val alarmeAntes = am.getStreamVolume(AudioManager.STREAM_ALARM)
        try { igualarVolumeDoAlarme(am); Config.evento(this, "leitura: ${texto.length} caracteres"); falarComTts(texto, vez); Config.evento(this, if (vez == Leitura.vez) "leitura: até o fim" else "leitura: parada") }
        catch (e: Exception) { Config.evento(this, "leitura falhou: ${e.message}") }
        finally { Leitura.acabou(vez); try { am.setStreamVolume(AudioManager.STREAM_ALARM, alarmeAntes, 0) } catch (e: Exception) { } }
    }

    private fun falarComTts(texto: String, vez: Long = 0) {
        val partes = Leitura.partes(texto)
        val pronto = CountDownLatch(1)
        val fim = CountDownLatch(1)
        var erro: String? = null
        var tts: TextToSpeech? = null
        tts = TextToSpeech(this) { status ->
            if (status != TextToSpeech.SUCCESS) { erro = "TTS do celular não iniciou"; pronto.countDown(); return@TextToSpeech }
            pronto.countDown()
        }
        try {
            if (!pronto.await(10, TimeUnit.SECONDS)) throw IllegalStateException("TTS do celular não respondeu")
            erro?.let { throw IllegalStateException(it) }
            val t = tts!!
            t.language = Locale("pt", "BR")
            ajustarVoz(t)
            t.setAudioAttributes(atributos)
            t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(u: String?) {}
                override fun onDone(u: String?) { if (u == "fim") fim.countDown() }
                @Deprecated("API antiga") override fun onError(u: String?) { erro = "erro no TTS"; fim.countDown() }
            })
            partes.forEachIndexed { k, p -> t.speak(p, if (k == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, null, if (k == partes.lastIndex) "fim" else "p$k") }
            // o prazo acompanha o tamanho: a voz lenta faz perto de 10 caracteres por segundo
            val limite = System.currentTimeMillis() + maxOf(120L, 60L + texto.length / 7) * 1000
            while (!fim.await(300, TimeUnit.MILLISECONDS)) {
                if (vez != 0L && vez != Leitura.vez) { t.stop(); break }
                if (System.currentTimeMillis() > limite) { erro = "tempo esgotado falando"; break }
            }
        } finally { try { tts?.shutdown() } catch (e: Exception) { } }
        erro?.let { throw IllegalStateException(it) }
    }
}

/** Grava a voz do celular em files/voz-medida.wav (diagnóstico por ADB, sem tocar nada). */
fun gravarVozCelular(ctx: Context, texto: String) {
    var tts: TextToSpeech? = null
    tts = TextToSpeech(ctx) { status ->
        val t = tts
        if (status != TextToSpeech.SUCCESS || t == null) { Config.evento(ctx, "voz medida: o TTS não iniciou"); return@TextToSpeech }
        t.language = Locale("pt", "BR")
        ajustarVozCelular(ctx, t)
        t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(u: String?) {}
            override fun onDone(u: String?) { Config.evento(ctx, "voz medida: arquivo pronto"); t.shutdown() }
            @Deprecated("API antiga") override fun onError(u: String?) { Config.evento(ctx, "voz medida: erro"); t.shutdown() }
        })
        t.synthesizeToFile(texto, null, java.io.File(ctx.filesDir, "voz-medida.wav"), "medida")
    }
}

/** Voz do celular escolhida pelo dono (gênero, voz preferida, tom e ritmo). Usada também pelo modo econômico do Ao vivo. */
fun ajustarVozCelular(ctx: Context, t: TextToSpeech) {
    val e = Config.estado(ctx)
    val genero = e.getString("genero", "m") ?: "m"
    try {
        val ptbr = t.voices?.filter { it.locale.language == "pt" && it.locale.country == "BR" } ?: emptyList()
        val pedida = e.getString("voz_preferida", "") ?: ""
        val masculinas = listOf("ptd", "pte")
        val escolhida = (if (pedida.isNotBlank()) ptbr.firstOrNull { it.name == pedida } else null)
            ?: (if (genero == "f") listOf("afs") else masculinas).firstNotNullOfOrNull { s -> ptbr.firstOrNull { it.name.contains(s) } }
            ?: (if (genero == "f") ptbr.firstOrNull { v -> masculinas.none { v.name.contains(it) } } else null)
            ?: ptbr.firstOrNull()
        if (escolhida != null) {
            t.voice = escolhida
            if (e.getString("voz_usada", "") != escolhida.name) {
                e.edit().putString("voz_usada", escolhida.name).apply()
                Config.evento(ctx, "voz do celular: ${escolhida.name} (disponíveis: ${ptbr.joinToString(",") { it.name }.take(120)})")
            }
        }
    } catch (ex: Exception) { /* fica a voz padrão */ }
    t.setPitch(e.getFloat("pitch", FalaService.pitchPadrao(genero)))
    t.setSpeechRate(e.getFloat("ritmo", FalaService.ritmoPadrao(genero)))
}

/** Leitura em voz alta que pode ser parada (0.25.1). `vez` identifica a leitura atual: mudou, a que está falando se cala. */
object Leitura {
    @Volatile var vez = 0L; private set
    var andando by androidx.compose.runtime.mutableStateOf(false); private set

    fun ler(ctx: Context, texto: String) {
        parar(); vez = System.currentTimeMillis(); andando = true
        androidx.core.content.ContextCompat.startForegroundService(ctx, Intent(ctx, FalaService::class.java).putExtra("id", "r" + vez.toString(36)).putExtra("repetir", true).putExtra("leitura", true).putExtra("vez", vez).putExtra("texto", texto))
    }
    fun parar() { if (vez != 0L) { vez = 0L; andando = false } }
    fun acabou(v: Long) { if (v == vez) { vez = 0L; andando = false } }

    /** O TTS recusa textos acima de 4000 caracteres: corta em fim de frase, sem perder nada. */
    fun partes(texto: String, max: Int = 1500): List<String> {
        val out = ArrayList<String>(); var r = texto.trim()
        while (r.length > max) {
            val j = r.substring(0, max); var c = j.lastIndexOfAny(charArrayOf('.', '!', '?', ';', '\n')); if (c < max / 3) c = j.lastIndexOf(' '); if (c < 1) c = max - 1
            out += r.substring(0, c + 1).trim(); r = r.substring(c + 1).trim()
        }
        if (r.isNotEmpty() || out.isEmpty()) out += r
        return out
    }
}
