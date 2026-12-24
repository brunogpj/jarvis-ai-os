package dev.jarvis.companion

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Histórico do Chat (0.6.0): as últimas 40 mensagens trocadas (voz, atalhos e digitadas), guardadas só no aparelho.
 * Mesmo molde do chat do web app (balões; você à direita, Jarvis à esquerda), mas sem sessão: o servidor não guarda estas conversas.
 */
object Historico {
    private const val CHAVE = "chat_hist"
    private const val MAX = 40
    private val trava = Any()

    /** `anexos` (0.20): nome, tipo e miniatura do que foi mandado junto; a imagem reabre pelo balão. O arquivo original não é guardado. */
    fun add(ctx: Context, voce: Boolean, texto: String, anexos: List<Anexo> = emptyList(), vozDoJarvis: Boolean = false) {
        val t = texto.trim()
        if (t.isEmpty() && anexos.isEmpty()) return
        synchronized(trava) {
            val l = ler(ctx)
            l.put(JSONObject().put("v", voce).put("t", t.take(if (t.startsWith(Midia.PREFIXO) || t.startsWith(Zap.MARCA)) 8000 else 1500)).put("em", System.currentTimeMillis())
                .apply { if (vozDoJarvis && !t.startsWith(Zap.MARCA)) put("j", true) }     // "ouvir" pode usar a voz do Jarvis; sem a marca (WhatsApp, anexos, mensagens antigas) fala o celular
                .apply { if (anexos.isNotEmpty()) put("a", JSONArray().also { j -> anexos.forEach { a -> j.put(JSONObject().put("n", a.nome).put("m", a.mime).put("f", a.miniatura?.name ?: "")) } }) })
            val corte = JSONArray()
            for (i in 0 until l.length()) if (i >= l.length() - MAX) corte.put(l.get(i)) else apagarMiniaturas(ctx, l.getJSONObject(i))
            Config.estado(ctx).edit().putString(CHAVE, corte.toString()).apply()
        }
    }

    fun ler(ctx: Context): JSONArray = try { JSONArray(Config.estado(ctx).getString(CHAVE, "[]")) } catch (e: Exception) { JSONArray() }

    private fun apagarMiniaturas(ctx: Context, m: JSONObject) {
        val a = m.optJSONArray("a") ?: return
        for (i in 0 until a.length()) Anexos.miniatura(ctx, a.getJSONObject(i).optString("f"))?.delete()
    }

    fun limpar(ctx: Context) { val l = ler(ctx); for (i in 0 until l.length()) apagarMiniaturas(ctx, l.getJSONObject(i)); Config.estado(ctx).edit().remove(CHAVE).apply() }

    /** Apaga só as mensagens marcadas; a chave de cada uma é `em|v` (hora em ms + quem falou). */
    fun remover(ctx: Context, chaves: Set<String>) {
        synchronized(trava) {
            val l = ler(ctx); val resto = JSONArray()
            for (i in 0 until l.length()) { val o = l.getJSONObject(i); if ("${o.optLong("em")}|${o.optBoolean("v")}" !in chaves) resto.put(o) else apagarMiniaturas(ctx, o) }
            Config.estado(ctx).edit().putString(CHAVE, resto.toString()).apply()
        }
    }

    /** Muda quando entra mensagem nova (a tela do Chat só se refaz então). */
    fun assinatura(ctx: Context): String = Config.estado(ctx).getString(CHAVE, "") ?: ""
}

/** Painel (0.6.0): os cartões do Dashboard do web app, lidos por android_dashboard e guardados para abrir já preenchido. */
object Painel {
    private const val CHAVE = "painel_cache"
    private const val EM = "painel_cache_em"

    fun buscar(ctx: Context): JSONObject? {
        val r = Api.post(ctx, JSONObject().put("action", "android_dashboard"), 60000) ?: return null
        if (!r.optBoolean("ok")) return null
        Config.estado(ctx).edit().putString(CHAVE, r.toString()).putLong(EM, System.currentTimeMillis()).apply()
        return r
    }

    fun cache(ctx: Context): JSONObject? = try { JSONObject(Config.estado(ctx).getString(CHAVE, "") ?: "") } catch (e: Exception) { null }
    fun idadeMs(ctx: Context): Long = System.currentTimeMillis() - Config.estado(ctx).getLong(EM, 0)
}
