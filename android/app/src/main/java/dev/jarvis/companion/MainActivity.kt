package dev.jarvis.companion

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.util.Base64
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessaging
import dev.jarvis.companion.ui.EstadoApp
import dev.jarvis.companion.ui.JarvisApp
import dev.jarvis.companion.ui.JarvisTema

/**
 * Tela do app (Jetpack Compose): Hoje (o dia numa linha do tempo), Chat, Finanças (atrás da digital, ver Cofre) e Mais (avisos, e-mails, alertas e o
 * aparelho), com o orbe no centro da barra. As telas moram em `ui/`; aqui ficam só o ciclo de vida, o
 * pareamento e os ganchos de ADB.
 *
 * Pareamento (uma vez, pelo computador, sem digitar nada no celular; o JSON NÃO fica no repositório):
 *   adb shell am start -n dev.jarvis.companion/.MainActivity --es config_b64 <JSON em base64>
 */
class MainActivity : ComponentActivity() {
    private val estado = EstadoApp()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )
        estado.anexador = Anexador(this)
        setContent { JarvisTema { JarvisApp(estado) } }
        tratarPareamento(intent)
        tratarAjusteDeVoz(intent)
        pedirPermissaoDeNotificacao()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        tratarPareamento(intent)
        tratarAjusteDeVoz(intent)
    }

    /** Saiu da tela, os valores se fecham: quem pegar o telefone depois encontra o cofre trancado. */
    override fun onStop() { super.onStop(); if (!isChangingConfigurations) Cofre.fechar(this) }
    override fun onUserInteraction() { super.onUserInteraction(); Cofre.tocou() }

    override fun onResume() {
        super.onResume()
        AckQueue.drenarAgora(this)
        NotifFila.drenarAgora(this)
        NotificacaoInterativa.drenar(this)
    }

    // ---------------------------------------------------------------- pareamento e ajuste por ADB (como antes)

    private fun tratarPareamento(i: Intent?) {
        val b64 = i?.getStringExtra("config_b64") ?: return
        i.removeExtra("config_b64")
        val json = try { String(Base64.decode(b64, Base64.DEFAULT), Charsets.UTF_8) } catch (e: Exception) { null }
        val erro = if (json == null) "base64 inválido" else Config.salvar(this, json)
        if (erro != null) { Config.evento(this, "pareamento recusado: $erro"); return }
        Config.evento(this, "pareamento aceito")
        try { Config.iniciarFirebase(this) } catch (e: Exception) { Config.evento(this, "Firebase não iniciou: ${e.message}"); return }
        FirebaseMessaging.getInstance().token.addOnCompleteListener { t ->
            if (!t.isSuccessful) { Config.evento(this, "FCM sem token: ${t.exception?.message}"); return@addOnCompleteListener }
            Thread {
                val ok = Api.registrar(this, t.result)
                Config.evento(this, if (ok) "aparelho registrado no Jarvis" else "NÃO consegui registrar o aparelho (sem rede ou token errado)")
            }.start()
        }
    }

    /**
     * Ajuste fino da voz do celular por ADB (a tela Dispositivo faz o mesmo sem computador):
     *   adb shell am start -n dev.jarvis.companion/.MainActivity --ef pitch 0.8 --ef ritmo 0.92 --es voz pt-br-x-pte-network --es testar "frase"
     * pitch/ritmo: 0.5 a 1.5; voz: nome exato de uma voz pt-BR; testar: fala a frase agora. "voz" vazia volta à escolha automática.
     */
    private fun tratarAjusteDeVoz(i: Intent?) {
        if (i == null) return
        Thread { Telemetria.lembrarWifi(applicationContext) }.start()
        val e = Config.estado(this).edit()
        var mudou = false
        if (i.hasExtra("pitch")) { e.putFloat("pitch", i.getFloatExtra("pitch", 0.88f).coerceIn(0.5f, 1.5f)); mudou = true }
        if (i.hasExtra("ritmo")) { e.putFloat("ritmo", i.getFloatExtra("ritmo", 0.95f).coerceIn(0.5f, 1.5f)); mudou = true }
        if (i.hasExtra("voz")) { e.putString("voz_preferida", i.getStringExtra("voz") ?: ""); mudou = true }
        i.getStringExtra("genero")?.takeIf { it == "m" || it == "f" }?.let { e.putString("genero", it); mudou = true }
        if (mudou) { e.apply(); Config.evento(this, "ajuste de voz gravado") }
        // --es gravarvoz "frase": a voz do celular, com o ajuste atual, num arquivo do app (files/voz-medida.wav), para medir tom e ritmo. O Android não deixa capturar o canal de alarme.
        i.getStringExtra("gravarvoz")?.let { gravarVozCelular(applicationContext, it) }
        // Diagnóstico por ADB (só leitura): --ez rotulos true grava nos eventos o nome que o app resolve para cada pacote da lista de notificações.
        // Se o nome não resolve, o servidor recebe o pacote no lugar do nome e descarta a notificação (visto em 10/11 com a Bíblia).
        if (i.getBooleanExtra("rotulos", false)) {
            NotificacaoService.apps(this).filter { it.startsWith("=") }.forEach { Config.evento(this, "rótulo " + it.substring(1).take(34) + " → " + NotificacaoService.rotuloPublico(this, it.substring(1))) }
            i.removeExtra("rotulos")
        }
        // Ouvir de novo a última fala por ADB (só repete o que o próprio Jarvis já falou): --ez repetir true
        if (i.getBooleanExtra("repetir", false)) { UltimaFala.repetir(this); i.removeExtra("repetir") }
        // Ensaio do aviso do WhatsApp sem mensagem de verdade: --ez zapteste true aceita `adb shell cmd notification post -S messaging …`; false desliga.
        if (i.hasExtra("zapteste")) { val on = i.getBooleanExtra("zapteste", false); Config.estado(this).edit().putBoolean("zap_teste", on).apply(); if (!on) Zap.esquecer(this, "Fulana Teste"); i.removeExtra("zapteste") }
        // Chat ESCRITO por ADB (o MIUI bloqueia digitar por ADB): --es chat "frase". Mesmo caminho do campo de texto, com os cartões de fotos/vídeos.
        i.getStringExtra("chat")?.let { frase ->
            i.removeExtra("chat"); estado.aba = dev.jarvis.companion.ui.Aba.CHAT
            val app = applicationContext
            Historico.add(app, true, frase)
            Thread { Historico.add(app, false, Conversa.perguntarR(app, frase, System.currentTimeMillis().toString(), cartoes = true, externo = true).texto) }.start()
        }
        // Modo viagem por ADB: --ez viagem true|false [--ei velteste <km/h> --ei limteste <km/h>] (a velocidade simulada permite testar sem dirigir; -1 volta ao GPS)
        if (i.hasExtra("velteste")) { Viagem.simulada = i.getIntExtra("velteste", -1); i.removeExtra("velteste") }
        if (i.hasExtra("limteste")) { Viagem.limiteSimulado = i.getIntExtra("limteste", -1); i.removeExtra("limteste") }
        if (i.hasExtra("viagem")) { if (i.getBooleanExtra("viagem", false)) Viagem.iniciar(this) else Viagem.encerrar(this); i.removeExtra("viagem") }
        // Abre a tela "Ouvindo" por ADB: --ez ouvir true [--ez demo true [--es fase ouvindo|pensando|falando|nada]]
        if (i.getBooleanExtra("ouvir", false)) {
            startActivity(Intent(this, ConversaActivity::class.java).putExtra("demo", i.getBooleanExtra("demo", false)).putExtra("fase", i.getStringExtra("fase")))
            i.removeExtra("ouvir"); i.removeExtra("demo"); i.removeExtra("fase")
        }
        // Abre uma aba por ADB (o MIUI bloqueia toques injetados): --ei aba 0|1|2|3 (Hoje, Chat, Finanças, Mais) [--es secao avisos|emails|alertas|autorizacoes|aparelho]
        if (i.hasExtra("aba")) { estado.rolar = -1; estado.aba = i.getIntExtra("aba", 0).coerceIn(0, 3); estado.secao = i.getStringExtra("secao") ?: ""; i.removeExtra("aba"); i.removeExtra("secao") }
        // Rola a aba aberta por ADB (toque e swipe são bloqueados no MIUI): --ei rolar <pixels>. Serve para capturar a tela inteira em partes.
        if (i.hasExtra("rolar")) { estado.rolar = i.getIntExtra("rolar", 0); i.removeExtra("rolar") }
        val frase = i.getStringExtra("testar")
        if (frase != null) {
            val s = Intent(this, FalaService::class.java).putExtra("id", "t" + System.currentTimeMillis().toString(36)).putExtra("texto", frase).putExtra("local", true)
            ContextCompat.startForegroundService(this, s)
        }
        i.removeExtra("pitch"); i.removeExtra("ritmo"); i.removeExtra("voz"); i.removeExtra("genero"); i.removeExtra("gravarvoz"); i.removeExtra("testar")
    }

    private fun pedirPermissaoDeNotificacao() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        }
    }
}
