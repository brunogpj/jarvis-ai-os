package dev.jarvis.companion

import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.util.zip.ZipInputStream

/**
 * Texto de Word, Excel e PowerPoint (0.20). O Gemini não lê esses formatos; por dentro eles são um zip de XML, e o texto sai aqui, no
 * aparelho. Só o texto: formatação, imagens e gráficos ficam de fora. Limites por item e no total barram um zip malicioso.
 */
object TextoDeArquivo {
    private const val MAX_ITEM = 8 * 1024 * 1024
    private const val MAX_TOTAL = 24 * 1024 * 1024
    const val MAX_TEXTO = 60000

    fun suporta(nome: String): Boolean = nome.substringAfterLast('.', "").lowercase() in setOf("docx", "xlsx", "pptx")

    fun ler(nome: String, entrada: InputStream): String {
        val partes = HashMap<String, String>()
        var total = 0
        ZipInputStream(entrada).use { z ->
            while (true) {
                val e = z.nextEntry ?: break
                val n = e.name
                if (n != "word/document.xml" && n != "xl/sharedStrings.xml" && !n.startsWith("xl/worksheets/sheet") && !n.startsWith("ppt/slides/slide")) continue
                if (!n.endsWith(".xml")) continue
                val saida = ByteArrayOutputStream(); val buf = ByteArray(16384)
                while (true) {
                    val q = z.read(buf); if (q < 0) break
                    saida.write(buf, 0, q); total += q
                    if (saida.size() > MAX_ITEM || total > MAX_TOTAL) throw IllegalArgumentException("arquivo grande demais por dentro")
                }
                partes[n] = saida.toString("UTF-8")
            }
        }
        val texto = when (nome.substringAfterLast('.', "").lowercase()) {
            "docx" -> corrido(partes["word/document.xml"].orEmpty(), "</w:p>")
            "pptx" -> emOrdem(partes, "ppt/slides/slide").mapIndexed { i, x -> "[Slide ${i + 1}]\n" + corrido(x, "</a:p>") }.joinToString("\n\n")
            else -> { val s = cadeias(partes["xl/sharedStrings.xml"].orEmpty()); emOrdem(partes, "xl/worksheets/sheet").mapIndexed { i, x -> "[Aba ${i + 1}]\n" + planilha(x, s) }.joinToString("\n\n") }
        }
        return texto.trim().take(MAX_TEXTO)
    }

    /** Conversa exportada do WhatsApp: o texto (só o fim, que é o que importa agora) e os áudios mais recentes, do mais antigo ao mais novo. */
    class ConversaExportada(val nome: String, val texto: String, val audios: List<Pair<String, ByteArray>>)

    /** null quando o zip não é uma conversa exportada (um único .txt com linhas datadas). */
    fun conversaDoZip(entrada: InputStream): ConversaExportada? {
        var nome = ""; var texto = ""; var textos = 0
        val audios = java.util.TreeMap<String, ByteArray>()      // PTT-aaaammdd-WAnnnn.opus: a ordem do nome é a ordem do tempo
        ZipInputStream(entrada).use { z ->
            while (true) {
                val e = z.nextEntry ?: break
                val n = e.name.substringAfterLast('/')
                val txt = n.endsWith(".txt", true); val audio = n.endsWith(".opus", true) || n.endsWith(".m4a", true)
                if (e.isDirectory || (!txt && !audio)) continue
                val limite = if (txt) MAX_ITEM else MAX_AUDIO
                val saida = ByteArrayOutputStream(); val buf = ByteArray(16384)
                while (saida.size() <= limite) { val q = z.read(buf); if (q < 0) break; saida.write(buf, 0, q) }
                if (saida.size() > limite) continue
                if (txt) { textos++; nome = n; texto = saida.toString("UTF-8") }
                else { audios[n] = saida.toByteArray(); if (audios.size > MAX_AUDIOS) audios.remove(audios.firstKey()) }
            }
        }
        if (textos != 1 || !pareceConversa(texto)) return null
        return ConversaExportada(nome, fim(texto), audios.toList())
    }

    fun pareceConversa(t: String): Boolean = t.lineSequence().take(40).count { Regex("^\\W?\\d{1,2}/\\d{1,2}/\\d{2,4},? \\d{1,2}:\\d{2}.*").matches(it) } >= 1

    /** As últimas mensagens que cabem, começando numa linha inteira. */
    fun fim(t: String): String {
        val x = t.trim()
        return if (x.length <= MAX_CONVERSA) x else "[mensagens mais antigas ficaram de fora]\n" + x.takeLast(MAX_CONVERSA).substringAfter('\n')
    }

    private const val MAX_AUDIOS = 3
    private const val MAX_AUDIO = 3 * 1024 * 1024
    private const val MAX_CONVERSA = 14000      // o servidor embute até 15 mil caracteres por texto

    private fun emOrdem(p: Map<String, String>, prefixo: String) = p.keys.filter { it.startsWith(prefixo) }
        .sortedBy { it.removePrefix(prefixo).removeSuffix(".xml").toIntOrNull() ?: 999 }.map { p.getValue(it) }

    private fun semMarcas(x: String): String {
        val sb = StringBuilder(x.length); var dentro = false
        for (c in x) when { c == '<' -> dentro = true; c == '>' -> dentro = false; !dentro -> sb.append(c) }
        return sb.toString().replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&")
    }

    /** Parágrafos (fim = "</w:p>" ou "</a:p>") viram linhas. */
    fun corrido(xml: String, fim: String): String = xml.replace("<w:tab/>", "\t").split(fim).map { semMarcas(it.replace("\n", " ")).trim() }.filter { it.isNotEmpty() }.joinToString("\n")

    fun cadeias(xml: String): List<String> = xml.split("</si>").dropLast(1).map { semMarcas(it.substringAfter("<si>", "")).trim() }

    /** Uma linha por linha da planilha, colunas separadas por " | ". Células vazias no meio são puladas; por isso cada valor leva a referência (A1). */
    fun planilha(xml: String, cadeias: List<String>): String {
        val linhas = ArrayList<String>()
        for (l in xml.split("</row>").dropLast(1)) {
            val cels = ArrayList<String>()
            for (c in l.split("<c ").drop(1)) {
                val cab = c.substringBefore(">")
                val ref = cab.substringAfter("r=\"", "").substringBefore("\"")
                val bruto = if (c.contains("<v>")) c.substringAfter("<v>").substringBefore("</v>") else if (c.contains("<is>")) semMarcas(c.substringAfter("<is>").substringBefore("</is>")) else ""
                val v = if (cab.contains("t=\"s\"")) cadeias.getOrElse(bruto.toIntOrNull() ?: -1) { "" } else semMarcas(bruto)
                if (v.isNotBlank()) cels.add("$ref: $v")
            }
            if (cels.isNotEmpty()) linhas.add(cels.joinToString(" | "))
            if (linhas.size >= 2000) break
        }
        return linhas.joinToString("\n")
    }
}
