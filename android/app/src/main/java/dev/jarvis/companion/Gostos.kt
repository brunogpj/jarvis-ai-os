package dev.jarvis.companion

import android.content.Context
import android.util.Xml
import org.json.JSONArray
import org.json.JSONObject
import org.xmlpull.v1.XmlPullParser
import java.io.StringReader
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.time.LocalDate
import java.util.Locale
import java.util.concurrent.Callable
import java.util.concurrent.Executors

/** Radar de jogos e músicas (0.25). Os gostos vêm do servidor (nunca do repositório); sem eles, valem temas gerais. As notícias vêm do Google Notícias. */
object Gostos {
    class Noticia(val titulo: String, val fonte: String, val em: Long, val link: String, val tema: String)
    private val JOGOS = listOf("emulador retrô", "jogo clássico remake", "recompilação jogo PC")

    fun lista(ctx: Context, k: String): List<String> = try { val a = JSONObject(Config.estado(ctx).getString("gostos", "") ?: "").getJSONArray(k); (0 until a.length()).map { a.getString(it) } } catch (_: Exception) { emptyList() }
    fun jogos(ctx: Context) = lista(ctx, "jogos").ifEmpty { JOGOS }
    fun buscar(ctx: Context) { val r = Api.post(ctx, JSONObject().put("action", "android_gostos")) ?: return; if (r.optBoolean("ok")) Config.estado(ctx).edit().putString("gostos", r.toString()).apply() }

    fun radar(temas: List<String>): List<Noticia>? {
        val pool = Executors.newFixedThreadPool(4)
        try {
            val r = pool.invokeAll(temas.take(12).map { t -> Callable { Rede.texto("https://news.google.com/rss/search?q=" + URLEncoder.encode("$t when:21d", "UTF-8") + "&hl=pt-BR&gl=BR&ceid=BR:pt-419")?.let { ler(it, t) } } }).map { try { it.get() } catch (_: Exception) { null } }
            if (r.all { it == null }) return null
            // no máximo 4 por tema, para um assunto quente não tomar a lista
            return r.filterNotNull().flatMap { it.sortedByDescending { n -> n.em }.take(4) }.distinctBy { chave(it.titulo) }.sortedByDescending { it.em }.take(24)
        } finally { pool.shutdownNow() }
    }
    private fun chave(t: String) = t.lowercase().filter { it.isLetterOrDigit() }.take(48)

    private fun ler(xml: String, tema: String): List<Noticia> {
        val out = ArrayList<Noticia>(); val fmt = SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss zzz", Locale.US)
        try {
            val p = Xml.newPullParser(); p.setInput(StringReader(xml))
            var item = false; var tit = ""; var link = ""; var data = ""; var fonte = ""
            while (p.next() != XmlPullParser.END_DOCUMENT) {
                if (p.eventType == XmlPullParser.START_TAG) when (p.name) {
                    "item" -> { item = true; tit = ""; link = ""; data = ""; fonte = "" }
                    "title" -> if (item) tit = p.nextText(); "link" -> if (item) link = p.nextText(); "pubDate" -> if (item) data = p.nextText(); "source" -> if (item) fonte = p.nextText()
                } else if (p.eventType == XmlPullParser.END_TAG && p.name == "item") {
                    item = false
                    if (tit.isNotBlank() && link.startsWith("https://")) out += Noticia(tit.removeSuffix(" - $fonte"), fonte, try { fmt.parse(data)?.time ?: 0 } catch (_: Exception) { 0 }, link, tema)
                }
            }
        } catch (_: Exception) { }
        return out
    }

    /** Três artistas por dia, sempre os mesmos ao longo do dia, passando por toda a lista. */
    fun doDia(todos: List<String>, dia: LocalDate = LocalDate.now(), n: Int = 3): List<String> {
        if (todos.size <= n) return todos
        val ini = ((dia.toEpochDay() * n) % todos.size).toInt()
        return (0 until n).map { todos[(ini + it) % todos.size] }
    }
}
