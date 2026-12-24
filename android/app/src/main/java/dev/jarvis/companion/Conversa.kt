package dev.jarvis.companion

import android.content.Context
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Conversa por toque (0.3.0): manda o que o dono disse ao Jarvis e devolve o texto que deve ser falado.
 *
 * O /exec perde respostas (302 → 404/HTML DEPOIS de executar). Por isso toda tentativa leva o MESMO `rid`: o servidor guarda a
 * resposta por rid+mensagem e devolve a mesma, sem executar de novo (e espera o original, se ainda estiver rodando).
 * Repetir sem rid re-executaria a ação (o resumo de e-mails já saiu 3x assim).
 */
object Conversa {
    private const val TENTATIVAS = 3
    private const val FALHA = "\u0000"

    /** O texto para falar. Nunca lança: falha vira uma frase honesta. */
    /**
     * Frase com VÁRIAS perguntas ("que horas são, que dia é hoje, quanto eu tenho livre e o que vence hoje"): o servidor atende um pedido
     * por mensagem e respondia só a última (08/11/2026). Divide nos começos de pergunta conhecidos; com menos de duas, devolve a frase inteira.
     * "me diga" / "e" / "ou" de ligação ficam de fora de cada parte.
     */
    // Sem regex de propósito: o Android usa o motor ICU, que recusa flags como (?U) (o app travou com isso em 08/11) e trata o \b de
    // forma diferente do Java do computador. A varredura abaixo confere letra por letra e dá o mesmo resultado nos dois.
    private val COMECOS = listOf("que horas", "que dia", "quantos", "quantas", "quanto", "quais", "qual", "o que", "quando")
    private val LIGACOES = listOf(" e", " ou", " também")

    private fun inicios(s: String): List<Int> {
        val m = s.lowercase()
        val achados = ArrayList<Int>()
        var i = 0
        while (i < m.length) {
            val c = COMECOS.firstOrNull { st ->
                m.startsWith(st, i) &&
                    (i == 0 || !m[i - 1].isLetterOrDigit()) &&
                    (i + st.length == m.length || !m[i + st.length].isLetterOrDigit())
            }
            if (c != null) { achados.add(i); i += c.length } else i++
        }
        return achados
    }

    private fun semLigacaoNoFim(p: String): String {
        var t = p.trim(' ', ',', '.')
        while (true) {
            val m = t.lowercase()
            val l = LIGACOES.firstOrNull { m.endsWith(it) } ?: return t
            t = t.substring(0, t.length - l.length).trim(' ', ',', '.')
        }
    }

    fun dividir(frase: String): List<String> {
        val s = frase.trim()
        if (Zap.ehPedido(s)) return listOf(s)
        val pos = inicios(s)
        if (pos.size < 2) return listOf(s)
        val partes = pos.mapIndexed { k, ini -> semLigacaoNoFim(s.substring(ini, if (k + 1 < pos.size) pos[k + 1] else s.length)) }
            .filter { it.length >= 4 }
        return if (partes.size >= 2) partes.take(5) else listOf(s)
    }

    /** Verdadeiro quando o último texto devolvido é uma resposta do Jarvis (e não um aviso de falha do próprio app). */
    @Volatile var respostaReal = false
    /** Conteúdo do WhatsApp: falado só pela voz do celular, para não sair do aparelho. */
    @Volatile var respostaPrivada = false

    /** Resposta + se veio de verdade do Jarvis (e não é um aviso de falha do próprio app). Sem estado compartilhado: serve para chamadas em paralelo. */
    data class Resposta(val texto: String, val real: Boolean, val privada: Boolean = false)

    fun perguntar(ctx: Context, pergunta: String, rid: String): String {
        val r = perguntarR(ctx, pergunta, rid)
        respostaReal = r.real
        respostaPrivada = r.privada
        return r.texto
    }

    fun perguntarR(ctx: Context, pergunta: String, rid: String, botao: Boolean = false, cartoes: Boolean = false, economico: Boolean = false, anexos: List<Anexo> = emptyList(), soLer: Boolean = false, externo: Boolean = false): Resposta {
        // WhatsApp pelo celular (0.21): resolvido aqui. `externo` = frase vinda de um Intent (qualquer app pode mandar um): nunca envia mensagem.
        if (!botao && !externo && anexos.isEmpty()) { try { Zap.tratar(ctx, pergunta, rid, cartoes, economico) } catch (e: Exception) { Config.evento(ctx, "whatsapp: falha (${e.javaClass.simpleName})"); null }?.let { return it } }
        val url = Config.url(ctx)
        val token = Config.token(ctx)
        if (url == null || token == null) return Resposta("O aplicativo ainda não está pareado com o Jarvis.", false)
        // "Onde eu estou", "daqui", "perto de mim": leva a posição do GPS (só nessas frases). O servidor transforma em endereço para o modelo.
        val local = if (!botao && anexos.isEmpty() && Localizacao.precisa(pergunta)) Localizacao.atual(ctx) else null
        if (!botao && anexos.isEmpty() && Localizacao.precisa(pergunta)) Config.evento(ctx, if (local != null) "conversa: posição enviada (±${local.accuracy.toInt()} m)" else "conversa: frase pede posição, mas o GPS não respondeu")
        var motivo = "sem resposta do servidor"
        for (t in 1..TENTATIVAS) {
            val r = tentar(url, token, pergunta, rid, botao, cartoes, economico, local, anexos, soLer)
            when {
                r.startsWith(FALHA) -> motivo = r.substring(1)
                r.isBlank() -> motivo = "resposta vazia"
                r.startsWith("Erro:") -> return Resposta("O Jarvis recusou o pedido. " + r.removePrefix("Erro:").trim(), false)
                else -> return Resposta(r.trim(), true)
            }
            Config.evento(ctx, "conversa: tentativa $t falhou ($motivo)")
            if (t < TENTATIVAS) try { Thread.sleep(3000L * t) } catch (e: InterruptedException) { }
        }
        return Resposta("Não consegui falar com o Jarvis agora: $motivo.", false)
    }

    /** Quem fala com a voz do Jarvis: nunca conteúdo privado (WhatsApp), amostras da voz do celular ("t…") nem avisos de viagem ("v…", que não podem esperar a rede). */
    fun usaVozDoJarvis(id: String, privada: Boolean): Boolean = !privada && !id.startsWith("t") && !id.startsWith("v")

    /** Quanto esperar pela síntese antes de cair para a voz do celular (texto longo leva mais). */
    fun esperaDaVoz(caracteres: Int): Long = 12000L + caracteres * 15L

    /** O áudio da fala na voz do Jarvis, direto na resposta (sem Drive e sem push), ou null: aí fala o celular. Sintetizar não executa nada, então pode repetir. */
    fun audioDoJarvis(ctx: Context, texto: String): java.io.File? {
        val url = Config.url(ctx) ?: return null
        val token = Config.token(ctx) ?: return null
        if (texto.isBlank()) return null
        val t0 = System.currentTimeMillis()
        val ate = t0 + esperaDaVoz(texto.length)
        var motivo = ""
        for (k in 1..2) {
            val resta = (ate - System.currentTimeMillis()).toInt()
            if (resta < 2500) break
            try {
                val c = URL(url).openConnection() as HttpURLConnection
                try {
                    c.requestMethod = "POST"; c.doOutput = true; c.connectTimeout = minOf(resta, 5000); c.readTimeout = resta
                    c.setRequestProperty("Content-Type", "application/json")
                    c.outputStream.use { it.write(JSONObject().put("action", "android_voz").put("direto", true).put("token", token).put("texto", texto).toString().toByteArray(Charsets.UTF_8)) }
                    if (c.responseCode !in 200..299) { motivo = "HTTP ${c.responseCode}"; continue }
                    val corpo = c.inputStream.bufferedReader().use { it.readText() }
                    if (corpo.trimStart().startsWith("<")) { motivo = "página no lugar do áudio"; continue }
                    val r = JSONObject(corpo)
                    if (!r.optBoolean("ok")) { motivo = r.optString("erro").take(80); break }
                    val b = android.util.Base64.decode(r.optString("audio"), android.util.Base64.DEFAULT)
                    if (b.size < 200) { motivo = "áudio vazio"; break }
                    val arq = java.io.File.createTempFile("voz", ".ogg", ctx.cacheDir)
                    arq.writeBytes(b)
                    Config.evento(ctx, "voz do Jarvis: ${texto.length} caracteres em ${System.currentTimeMillis() - t0} ms")
                    return arq
                } finally { c.disconnect() }
            } catch (e: Exception) { motivo = e.javaClass.simpleName }
        }
        Config.evento(ctx, "voz do Jarvis indisponível ($motivo): falo pela voz do celular")
        return null
    }

    /** Uma tentativa. Falha de rede ou página HTML (o 404 do segundo salto) volta com o prefixo de falha. */
    private fun tentar(url: String, token: String, pergunta: String, rid: String, botao: Boolean = false, cartoes: Boolean = false, economico: Boolean = false, local: android.location.Location? = null, anexos: List<Anexo> = emptyList(), soLer: Boolean = false): String {
        return try {
            val c = URL(url).openConnection() as HttpURLConnection
            c.requestMethod = "POST"
            c.doOutput = true
            c.connectTimeout = 15000
            c.readTimeout = 170000          // o modelo pode levar mais de 2 minutos; o servidor tem teto de 6
            c.instanceFollowRedirects = true
            c.setRequestProperty("Content-Type", "application/json")
            val corpo = JSONObject().put("action", "android_conversa").put("token", token)
                .put("message", pergunta).put("rid", rid).put("falar", "local")
            if (economico) corpo.put("economico", true)   // modo econômico do Ao vivo: o agente usa o modelo mais barato (ECO_MODELO)
            if (cartoes) corpo.put("cartoes", true)   // chat escrito: fotos/vídeos voltam como cartões (Midia.kt)
            if (botao) corpo.put("botao", true)   // toque num botão Sim/Não/Desfaz: o servidor só consulta a confirmação pendente, nunca cai no modelo
            if (local != null) corpo.put("lat", local.latitude).put("lon", local.longitude).put("precisao_m", local.accuracy.toInt())
            if (soLer) corpo.put("soLer", true)
            val bytes = if (anexos.isEmpty()) corpo.toString().toByteArray(Charsets.UTF_8) else Anexos.corpo(corpo, anexos)
            c.outputStream.use { it.write(bytes) }
            val codigo = c.responseCode
            val ok = codigo in 200..299
            val texto = (if (ok) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            c.disconnect()
            when {
                !ok -> FALHA + "HTTP $codigo"
                texto.trimStart().startsWith("<") -> FALHA + "o servidor devolveu uma página em vez da resposta"
                else -> texto
            }
        } catch (e: OutOfMemoryError) {
            "Erro: o anexo é grande demais para este celular. Mande um arquivo menor."
        } catch (e: Exception) {
            FALHA + e.javaClass.simpleName
        }
    }
}
