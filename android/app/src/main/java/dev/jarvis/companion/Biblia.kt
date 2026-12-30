package dev.jarvis.companion

import android.content.Context
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/** Leitura da Bíblia (0.25): Bíblia Livre, em português atual, pela bible-api.com. Cada capítulo lido fica guardado e abre sem internet. */
object Biblia {
    const val CREDITO = "Bíblia Livre, licença CC BY 3.0 BR"
    class Livro(val id: String, val nome: String, val capitulos: Int)
    val livros: List<Livro> = ("GEN Gênesis 50|EXO Êxodo 40|LEV Levítico 27|NUM Números 36|DEU Deuteronômio 34|JOS Josué 24|JDG Juízes 21|RUT Rute 4|1SA 1 Samuel 31|2SA 2 Samuel 24|1KI 1 Reis 22|2KI 2 Reis 25|1CH 1 Crônicas 29|" +
        "2CH 2 Crônicas 36|EZR Esdras 10|NEH Neemias 13|EST Ester 10|JOB Jó 42|PSA Salmos 150|PRO Provérbios 31|ECC Eclesiastes 12|SNG Cânticos 8|ISA Isaías 66|JER Jeremias 52|LAM Lamentações 5|EZK Ezequiel 48|DAN Daniel 12|" +
        "HOS Oseias 14|JOL Joel 3|AMO Amós 9|OBA Obadias 1|JON Jonas 4|MIC Miqueias 7|NAM Naum 3|HAB Habacuque 3|ZEP Sofonias 3|HAG Ageu 2|ZEC Zacarias 14|MAL Malaquias 4|MAT Mateus 28|MRK Marcos 16|LUK Lucas 24|JHN João 21|" +
        "ACT Atos 28|ROM Romanos 16|1CO 1 Coríntios 16|2CO 2 Coríntios 13|GAL Gálatas 6|EPH Efésios 6|PHP Filipenses 4|COL Colossenses 4|1TH 1 Tessalonicenses 5|2TH 2 Tessalonicenses 3|1TI 1 Timóteo 6|2TI 2 Timóteo 4|TIT Tito 3|" +
        "PHM Filemom 1|HEB Hebreus 13|JAS Tiago 5|1PE 1 Pedro 5|2PE 2 Pedro 3|1JN 1 João 5|2JN 2 João 1|3JN 3 João 1|JUD Judas 1|REV Apocalipse 22")
        .split("|").map { Livro(it.take(3), it.drop(4).substringBeforeLast(' '), it.substringAfterLast(' ').toInt()) }

    /** Onde ele parou: índice do livro e capítulo. Começa em João 1. */
    fun posicao(ctx: Context): Pair<Int, Int> {
        val e = Config.estado(ctx); val l = e.getInt("biblia_livro", 42).coerceIn(0, 65)
        return l to e.getInt("biblia_cap", 1).coerceIn(1, livros[l].capitulos)
    }
    fun comecou(ctx: Context) = Config.estado(ctx).contains("biblia_livro")
    fun guardar(ctx: Context, l: Int, c: Int) { Config.estado(ctx).edit().putInt("biblia_livro", l).putInt("biblia_cap", c).apply() }
    fun seguinte(l: Int, c: Int): Pair<Int, Int>? = if (c < livros[l].capitulos) l to c + 1 else if (l < 65) l + 1 to 1 else null
    fun anterior(l: Int, c: Int): Pair<Int, Int>? = if (c > 1) l to c - 1 else if (l > 0) l - 1 to livros[l - 1].capitulos else null

    fun capitulo(ctx: Context, l: Int, c: Int): List<Pair<Int, String>>? {
        val arq = File(File(ctx.filesDir, "biblia").apply { mkdirs() }, "${livros[l].id}-$c.json")
        val txt = if (arq.exists()) arq.readText() else Rede.texto("https://bible-api.com/data/blivre/${livros[l].id}/$c") ?: return null
        return try {
            val v = JSONObject(txt).getJSONArray("verses")
            val lidos = (0 until v.length()).map { v.getJSONObject(it).let { x -> x.getInt("verse") to x.getString("text").replace(Regex("\\s+"), " ").trim() } }
            if (lidos.isEmpty()) null else { if (!arq.exists()) arq.writeText(txt); lidos }
        } catch (_: Exception) { arq.delete(); null }
    }

    /** Pedaços que cabem na voz do celular (limite de 4000 caracteres por fala), sem partir versículo. */
    fun paraOuvir(titulo: String, versos: List<Pair<Int, String>>, max: Int = 3400): List<String> {
        val out = ArrayList<String>(); var b = StringBuilder(titulo).append(". ")
        versos.forEach { (_, t) -> if (b.length + t.length > max && b.isNotEmpty()) { out += b.toString().trim(); b = StringBuilder() }; b.append(t).append(' ') }
        if (b.isNotBlank()) out += b.toString().trim()
        return out
    }
}

/** GET simples de texto público, sem token nem dado do dono. */
object Rede {
    fun texto(url: String, max: Int = 1_500_000): String? = try {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 12000; c.readTimeout = 15000; c.setRequestProperty("User-Agent", "Mozilla/5.0 (Android)")
        try { if (c.responseCode in 200..299) c.inputStream.bufferedReader().use { r -> val b = StringBuilder(); val buf = CharArray(8192); while (b.length < max) { val n = r.read(buf); if (n < 0) break; b.append(buf, 0, n) }; b.toString() } else null } finally { c.disconnect() }
    } catch (_: Exception) { null }
}
