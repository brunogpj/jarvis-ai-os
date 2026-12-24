package dev.jarvis.companion

import android.app.Notification
import android.app.RemoteInput
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap

/**
 * WhatsApp pelo próprio celular (0.21, 22/12/2026), sem robô e sem número conectado: lê as notificações das conversas que o dono LIBEROU e
 * responde pelo botão "Responder" da própria notificação, sempre com o "sim" dele.
 *
 * PRIVACIDADE: desligado por padrão. Ligado, o app anota só o NOME de quem notificou e avisa com ele; o texto só é guardado das
 * conversas marcadas, num arquivo do app, por 48 h e até 100 mensagens cada. Nada sai do celular sozinho: só o que ele pede para resumir vai
 * ao Jarvis, naquele momento. Mensagem de voz, foto e conversa silenciada não aparecem aqui (a notificação não traz): para isso há o Compartilhar.
 */
object Zap {
    val PACOTES = setOf("com.whatsapp", "com.whatsapp.w4b")
    private const val VALIDADE = 48 * 3_600_000L
    private const val MAX_POR_CONVERSA = 100
    private val trava = Any()

    /** O app do WhatsApp ou, só no ensaio por ADB (app de depuração + `--ez zapteste true`), o `cmd notification post` do próprio cabo. */
    fun ehZap(ctx: Context, pacote: String) = pacote in PACOTES || (pacote == "com.android.shell" && Config.estado(ctx).getBoolean("zap_teste", false))

    private class Botao(val chave: String, val acao: Notification.Action) { val em = System.currentTimeMillis(); @Volatile var naTela = true }
    // Conversa → "Responder" da última notificação. Fica guardado depois que ela some: em 23/12 a conversa foi lida 8 s antes do toque em
    // Enviar, o botão já tinha sido descartado e o app só abria o WhatsApp. O Android mantém a ação válida até o WhatsApp cancelá-la.
    private val botoes = ConcurrentHashMap<String, Botao>()
    private fun botao(nome: String) = botoes[nome]?.takeIf { it.naTela || System.currentTimeMillis() - it.em < 12 * 3_600_000L }

    private val naTela = ConcurrentHashMap<String, String>()     // chave da notificação aberta → conversa (só o nome), liberada ou não
    private val ultimoTs = ConcurrentHashMap<String, Long>()     // conversa não liberada → hora da última mensagem avisada (o WhatsApp republica a mesma notificação)

    private class Proposta(val nome: String, val texto: String, val em: Long)
    @Volatile private var proposta: Proposta? = null

    // ---------- escolhas do dono ----------
    fun ligado(ctx: Context) = Config.estado(ctx).getBoolean("zap_ligado", false)
    fun ligar(ctx: Context, sim: Boolean) {
        Config.estado(ctx).edit().putBoolean("zap_ligado", sim).apply()
        if (!sim) { botoes.clear(); proposta = null; synchronized(trava) { arq(ctx).delete() }; Config.estado(ctx).edit().remove("zap_vistas").apply() }
        else NotificacaoService.instancia?.lerAbertas()
        Config.evento(ctx, "whatsapp: leitura " + if (sim) "ligada" else "desligada (mensagens guardadas apagadas)")
    }
    fun permitidas(ctx: Context): Set<String> = Config.estado(ctx).getStringSet("zap_permitidas", emptySet())!!.toSet()
    fun permitir(ctx: Context, nome: String, sim: Boolean) {
        val s = permitidas(ctx).toMutableSet(); if (sim) s.add(nome) else s.remove(nome)
        val mudas = mudas(ctx).toMutableSet().apply { remove(nome) }
        Config.estado(ctx).edit().putStringSet("zap_permitidas", s).putStringSet("zap_mudas", mudas).apply()
        Config.evento(ctx, "whatsapp: conversa " + if (sim) "liberada" else "retirada")
        if (!sim) synchronized(trava) { val o = ler(ctx); o.remove(nome); gravar(ctx, o) } else NotificacaoService.instancia?.lerAbertas()
    }
    /** Tira a conversa de tudo (lista, permissão e mensagens guardadas): limpa o ensaio por ADB. */
    fun esquecer(ctx: Context, nome: String) {
        permitir(ctx, nome, false)
        synchronized(trava) { val v = try { JSONObject(Config.estado(ctx).getString("zap_vistas", "{}") ?: "{}") } catch (_: Exception) { JSONObject() }; v.remove(nome); Config.estado(ctx).edit().putString("zap_vistas", v.toString()).apply() }
    }

    private fun mudas(ctx: Context): Set<String> = Config.estado(ctx).getStringSet("zap_mudas", emptySet())!!.toSet()
    /** "Não avisar": vale para a conversa não liberada; liberar depois volta a avisar. */
    fun calar(ctx: Context, nome: String) { Config.estado(ctx).edit().putStringSet("zap_mudas", mudas(ctx) + nome).apply(); Config.evento(ctx, "whatsapp: conversa sem aviso") }

    /** Conversas que já notificaram, a mais recente primeiro (só o nome). */
    fun vistas(ctx: Context): List<String> = try {
        val o = JSONObject(Config.estado(ctx).getString("zap_vistas", "{}") ?: "{}")
        (o.keys().asSequence().toList() + permitidas(ctx)).distinct().sortedByDescending { o.optLong(it) }
    } catch (_: Exception) { permitidas(ctx).toList() }

    // ---------- notificações ----------
    fun chegou(ctx: Context, sbn: StatusBarNotification, avisar: Boolean = false) {
        if (!ehZap(ctx, sbn.packageName) || !ligado(ctx)) return
        val n = sbn.notification
        val estilo = NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(n)
        if (estilo == null) { if (avisar) Config.evento(ctx, "whatsapp: notificação que não é conversa (${n.channelId.orEmpty().substringBefore('@').take(30)})"); return }      // backup, chamada, "verificando mensagens"
        val grupo = estilo.isGroupConversation
        val nome = ZapFrases.nomeConversa((estilo.conversationTitle ?: n.extras.getCharSequence(Notification.EXTRA_TITLE) ?: "").toString(), grupo)
        if (nome.isBlank() || nome.equals("WhatsApp", true)) return
        synchronized(trava) {
            val v = try { JSONObject(Config.estado(ctx).getString("zap_vistas", "{}") ?: "{}") } catch (_: Exception) { JSONObject() }
            v.put(nome, sbn.postTime)
            while (v.length() > 60) v.remove(v.keys().asSequence().minByOrNull { v.optLong(it) } ?: break)
            Config.estado(ctx).edit().putString("zap_vistas", v.toString()).apply()
        }
        naTela[sbn.key] = nome
        if (nome !in permitidas(ctx)) {
            // 23/12: o app ficava mudo aqui e parecia quebrado. Sem ler o texto, avisa só o nome e oferece liberar.
            val ts = estilo.messages.filter { it.person != null }.maxOfOrNull { it.timestamp } ?: 0L
            val antes = ultimoTs.put(nome, maxOf(ts, ultimoTs[nome] ?: 0L))
            if (avisar && ts > (antes ?: (System.currentTimeMillis() - 600_000L)) && nome !in mudas(ctx)) ZapAviso.oferecer(ctx, nome, grupo)
            return
        }
        n.actions?.firstOrNull { a -> a.remoteInputs?.any { it.allowFreeFormInput } == true }?.let { botoes[nome] = Botao(sbn.key, it) }
        val novas = ArrayList<String>()
        synchronized(trava) {
            val o = ler(ctx); val l = o.optJSONArray(nome) ?: JSONArray()
            val ja = (0 until l.length()).map { l.getJSONObject(it).let { m -> "${m.optLong("ts")}|${m.optString("t")}" } }.toHashSet()
            for (m in estilo.messages) {
                val t = m.text?.toString()?.trim().orEmpty().take(2000)
                if (t.isEmpty() || !ja.add("${m.timestamp}|$t")) continue
                l.put(JSONObject().put("ts", m.timestamp).put("de", m.person?.name?.toString() ?: "Eu").put("t", t).put("nova", m.person != null))
                if (m.person != null) novas.add(t)
            }
            val corte = JSONArray(); for (i in maxOf(0, l.length() - MAX_POR_CONVERSA) until l.length()) corte.put(l.get(i))
            o.put(nome, corte); gravar(ctx, o)
        }
        if (avisar) ZapAviso.chegou(ctx, nome, grupo, novas)
    }

    fun saiu(ctx: Context, chave: String, lida: Boolean) {
        val nome = naTela.remove(chave) ?: return
        botoes[nome]?.let { if (it.chave == chave) it.naTela = false }
        if (lida) { marcarLida(ctx, nome); ZapAviso.lida(ctx, nome) }
    }

    private fun marcarLida(ctx: Context, nome: String) = synchronized(trava) {
        val o = ler(ctx); val l = o.optJSONArray(nome) ?: return@synchronized
        for (i in 0 until l.length()) l.getJSONObject(i).put("nova", false)
        gravar(ctx, o)
    }

    private fun arq(ctx: Context) = File(ctx.filesDir, "zap.json")
    private fun ler(ctx: Context): JSONObject {
        val o = try { JSONObject(arq(ctx).readText()) } catch (_: Exception) { return JSONObject() }
        val limite = System.currentTimeMillis() - VALIDADE
        for (k in o.keys().asSequence().toList()) {
            val l = o.getJSONArray(k); val r = JSONArray()
            for (i in 0 until l.length()) if (l.getJSONObject(i).optLong("ts") >= limite) r.put(l.get(i))
            if (r.length() == 0) o.remove(k) else o.put(k, r)
        }
        return o
    }
    private fun gravar(ctx: Context, o: JSONObject) { try { arq(ctx).writeText(o.toString()) } catch (_: Exception) {} }

    // ---------- pedidos falados ou digitados ----------
    /** true quando a frase é de WhatsApp: o divisor de perguntas não pode cortar "responde à Maria que horas eu chego". */
    fun ehPedido(frase: String) = ZapFrases.interpretar(frase) is ZapFrases.Pedido.Enviar

    /** Resposta pronta, ou null para o pedido seguir ao servidor. Chamar fora da thread principal. */
    fun tratar(ctx: Context, frase: String, rid: String, cartoes: Boolean, economico: Boolean): Conversa.Resposta? {
        fun fala(t: String) = Conversa.Resposta(t, true, privada = true)
        val pr = proposta; proposta = null
        if (pr != null && System.currentTimeMillis() - pr.em < 180_000L) {
            if (ZapFrases.ehSim(frase)) return fala(responder(ctx, pr.nome, pr.texto))
            if (ZapFrases.ehNao(frase)) return fala("Certo, não enviei nada.")
        }
        val p = ZapFrases.interpretar(frase) ?: return null
        val on = ligado(ctx); val livres = if (on) permitidas(ctx) else emptySet()
        when (p) {
            is ZapFrases.Pedido.Quem -> {
                if (!on) return if (ZapFrases.citaZap(frase)) fala("A leitura do WhatsApp está desligada. Ligue em Dispositivo, no cartão WhatsApp, e escolha as conversas.") else null
                val outras = naTela.values.distinct().filter { it !in livres }.take(6).map { ZapFrases.falado(it) }
                val fora = if (outras.isEmpty()) "" else " Também há mensagem de " + outras.joinToString(", ") + ", que você ainda não liberou para eu ler."
                if (livres.isEmpty()) return fala(if (outras.isEmpty()) "Nenhuma mensagem na tela e nenhuma conversa liberada ainda. Quando chegar uma, toque em Liberar e resumir no meu aviso." else fora.trim().replaceFirst("Também há", "Há"))
                val o = synchronized(trava) { ler(ctx) }
                val l = o.keys().asSequence().mapNotNull { k -> val a = o.getJSONArray(k); val n = (0 until a.length()).count { a.getJSONObject(it).optBoolean("nova") }; if (n > 0 && k in livres) k to n else null }.sortedByDescending { it.second }.toList()
                if (l.isEmpty()) return fala("Nenhuma mensagem nova nas conversas que você liberou.$fora")
                return fala("Mensagens novas: " + l.take(8).joinToString("; ") { "${ZapFrases.falado(it.first)}, ${it.second}" } + ".$fora Quer que eu resuma alguma? Diga: resume a conversa de ${ZapFrases.falado(l[0].first)}.")
            }
            is ZapFrases.Pedido.Resumir -> {
                val c = ZapFrases.casar(p.nome, livres)
                if (c.isEmpty()) return if (!p.explicito) null else fala(
                    if (!on) "A leitura do WhatsApp está desligada. Você pode exportar a conversa para mim pelo Compartilhar, ou ligar em Dispositivo, no cartão WhatsApp."
                    else "\"${p.nome}\" não está entre as conversas liberadas. Libere em Dispositivo, no cartão WhatsApp, ou exporte a conversa para mim.")
                if (c.size > 1) return fala("Qual delas: " + c.take(4).joinToString(", ") + "?")
                return resumir(ctx, c[0], rid, cartoes, economico)
            }
            is ZapFrases.Pedido.Enviar -> {
                val c = ZapFrases.casar(p.nome, livres)
                if (c.isEmpty() && !p.explicito) return null
                if (c.size > 1) return fala("Tenho mais de uma conversa com esse nome: " + c.take(4).joinToString(", ") + ". Repita com o nome completo.")
                val nome = c.firstOrNull()
                if (nome != null && botao(nome) != null) {
                    proposta = Proposta(nome, p.texto, System.currentTimeMillis())
                    return fala("Vou responder a $nome no WhatsApp: \"${p.texto}\". Diga sim ou não.")
                }
                return fala(abrirConversa(ctx, nome ?: p.nome, p.texto))
            }
        }
    }

    fun temMensagens(ctx: Context, nome: String) = synchronized(trava) { (ler(ctx).optJSONArray(nome)?.length() ?: 0) > 0 }

    /** Mensagens guardadas e, com a pasta de áudios liberada, os 3 áudios mais recentes. */
    fun resumir(ctx: Context, nome: String, rid: String, cartoes: Boolean, economico: Boolean): Conversa.Resposta {
        val l = synchronized(trava) { ler(ctx).optJSONArray(nome) }?.takeIf { it.length() > 0 && nome in permitidas(ctx) }
            ?: return Conversa.Resposta("Não tenho mensagens recentes de $nome. Guardo só o que chegou por notificação nas últimas 48 horas.", true, privada = true)
        val audios = ArrayList<Anexo>()
        val voz = (0 until l.length()).map { l.getJSONObject(it) }.filter { ZapFrases.ehAudio(it.optString("t")) }.takeLast(3)
        for (m in voz) { val a = ZapAudio.achar(ctx, m.optLong("ts"), m.optString("t")); if (a != null) { audios.add(a); m.put("t", m.optString("t") + " [áudio anexado: ${a.nome}]") } else m.put("t", m.optString("t") + " [áudio não disponível para leitura]") }
        Config.evento(ctx, "whatsapp: resumo pedido (${l.length()} mensagens, ${audios.size} de ${voz.size} áudio(s))")
        val r = Conversa.perguntarR(ctx, "", rid, cartoes = cartoes, economico = economico, anexos = listOf(Anexos.deTexto(Anexos.PREFIXO_CONVERSA + nome, comoTexto(l))) + audios)
        Anexos.soltar(audios)
        val falta = voz.size - audios.size
        val nota = if (falta > 0 && r.real) "\n\nNão consegui abrir " + (if (falta == 1) "um áudio" else "$falta áudios") + (if (ZapAudio.liberada(ctx) == null) ": libere a pasta de áudios em Dispositivo, no cartão WhatsApp, ou compartilhe o áudio comigo." else ": compartilhe comigo pelo WhatsApp.") else ""
        val c = cartao(r.texto)
        val texto = if (nota.isEmpty()) r.texto else if (c == null) r.texto + nota else MARCA + JSONObject(r.texto.removePrefix(MARCA)).put("texto", c.texto + nota)
        return Conversa.Resposta(texto, r.real, privada = true)
    }

    private fun comoTexto(l: JSONArray): String {
        val f = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale("pt", "BR"))
        return "[mensagens recebidas por notificação; as que o dono enviou podem faltar]\n" + (0 until l.length()).joinToString("\n") { i -> l.getJSONObject(i).let { "${f.format(Date(it.optLong("ts")))} - ${it.optString("de")}: ${it.optString("t")}" } }
    }

    /** Usa o "Responder" da última notificação da conversa: é o próprio WhatsApp que envia. */
    fun responder(ctx: Context, nome: String, texto: String): String {
        val b = botao(nome) ?: return abrirConversa(ctx, nome, texto)
        return try {
            val entradas = b.acao.remoteInputs
            val dados = Bundle(); entradas.filter { it.allowFreeFormInput }.forEach { dados.putCharSequence(it.resultKey, texto) }
            val i = Intent().addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
            RemoteInput.addResultsToIntent(entradas, i, dados)
            b.acao.actionIntent.send(ctx, 0, i)
            marcarLida(ctx, nome)
            Config.evento(ctx, "whatsapp: resposta entregue ao WhatsApp (${texto.length} caracteres${if (b.naTela) "" else "; notificação já fechada"})")
            "Resposta entregue ao WhatsApp para $nome." + if (b.naTela) "" else " A notificação já tinha saído da tela, então confira na conversa se ela apareceu."
        } catch (e: Exception) {
            botoes.remove(nome)
            Config.evento(ctx, "whatsapp: responder falhou (${e.javaClass.simpleName})")
            abrirConversa(ctx, nome, texto)
        }
    }

    /** Sem notificação aberta: abre a conversa com o texto digitado (número dos contatos do Google) e o dono toca em enviar. */
    private fun abrirConversa(ctx: Context, nome: String, texto: String): String {
        val r = Api.post(ctx, JSONObject().put("action", "android_contato").put("nome", nome))
        val tel = r?.optString("telefone").orEmpty()
        val op = r?.optJSONArray("opcoes")
        if (tel.isEmpty() && op != null && op.length() > 1) return "Encontrei mais de um contato: " + (0 until op.length()).joinToString(", ") { op.getString(it) } + ". Repita com o nome completo."
        val ok = if (tel.isNotEmpty()) try {
            ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$tel?text=" + Uri.encode(texto))).setPackage("com.whatsapp").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true
        } catch (_: Exception) { false } else Anexos.responderNoWhatsApp(ctx, texto)
        Config.evento(ctx, "whatsapp: aberto com texto pronto (" + (if (tel.isNotEmpty()) "contato" else "escolha do contato") + if (ok) ")" else "; falhou)")
        return if (!ok) "Não consegui abrir o WhatsApp."
            else if (tel.isNotEmpty()) "Abri a conversa com ${r!!.optString("nome", nome)} com o texto pronto. É só conferir e tocar em enviar."
            else "Não achei o número de $nome nos contatos. Abri o WhatsApp com o texto pronto: escolha a conversa e envie."
    }

    // ---------- cartão com botões ----------
    const val MARCA = "§ZAP§"
    class Cartao(val texto: String, val resposta: String, val acoes: List<JSONObject>)
    fun cartao(t: String): Cartao? = if (!t.startsWith(MARCA)) null else try {
        val o = JSONObject(t.removePrefix(MARCA)); val a = o.optJSONArray("acoes") ?: JSONArray()
        Cartao(o.optString("texto"), o.optString("resposta"), (0 until a.length()).map { a.getJSONObject(it) })
    } catch (_: Exception) { null }

    /** O que se lê em voz alta. */
    fun falavel(t: String): String = cartao(t)?.let { it.texto + if (it.resposta.isBlank()) "" else "\n\nResposta sugerida: " + it.resposta } ?: t

    /** Toque num botão de agenda ou tarefa. O /exec perde respostas; repetir é seguro (o servidor não cria duas vezes). */
    fun executar(ctx: Context, acao: JSONObject, confirmado: Boolean): JSONObject {
        for (i in 0..2) {
            Api.post(ctx, JSONObject().put("action", "android_acao").put("acao", acao).put("confirmado", confirmado), 45000)?.let {
                if (it.optBoolean("ok")) { val e = Config.estado(ctx); e.edit().putStringSet("zap_feitas", (e.getStringSet("zap_feitas", emptySet())!! + acao.optString("rotulo")).toList().takeLast(200).toSet()).apply() }
                return it
            }
            Thread.sleep(2000)
        }
        return JSONObject().put("ok", false).put("mensagem", "Não consegui falar com o Jarvis. Toque de novo; não duplica.")
    }
    fun feita(ctx: Context, acao: JSONObject) = acao.optString("rotulo") in Config.estado(ctx).getStringSet("zap_feitas", emptySet())!!
}
