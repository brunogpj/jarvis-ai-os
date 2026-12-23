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
