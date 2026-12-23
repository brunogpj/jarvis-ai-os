package dev.jarvis.companion

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

class AnexosTest {
    private fun zip(vararg itens: Pair<String, String>) = ByteArrayOutputStream().also { s ->
        ZipOutputStream(s).use { z -> itens.forEach { (n, t) -> z.putNextEntry(ZipEntry(n)); z.write(t.toByteArray()); z.closeEntry() } }
    }.toByteArray().let { ByteArrayInputStream(it) }

    @Test fun word() = assertEquals("Olá & bem-vindo\nSegunda linha", TextoDeArquivo.ler("a.docx", zip("word/document.xml" to
        "<w:body><w:p><w:r><w:t>Olá &amp; </w:t></w:r><w:r><w:t>bem-vindo</w:t></w:r></w:p><w:p/><w:p><w:t>Segunda linha</w:t></w:p></w:body>")))

    @Test fun excel() {
        val t = TextoDeArquivo.ler("b.xlsx", zip(
            "xl/worksheets/sheet1.xml" to "<sheetData><row r=\"1\"><c r=\"A1\" s=\"2\" t=\"s\"><v>1</v></c><c r=\"C1\"><v>42.5</v></c><c r=\"D1\" s=\"1\"/></row><row r=\"2\"><c r=\"A2\" t=\"inlineStr\"><is><t>x</t></is></c></row></sheetData>",
            "xl/sharedStrings.xml" to "<sst><si><t>zero</t></si><si><r><t>Fre</t></r><r><t>te</t></r></si></sst>"))
        assertEquals("[Aba 1]\nA1: Frete | C1: 42.5\nA2: x", t)
    }

    @Test fun slidesEmOrdemNumerica() {
        val t = TextoDeArquivo.ler("c.pptx", zip("ppt/slides/slide10.xml" to "<a:p><a:t>dez</a:t></a:p>", "ppt/slides/slide2.xml" to "<a:p><a:t>dois</a:t></a:p>"))
        assertTrue(t.indexOf("dois") < t.indexOf("dez"))
    }

    @Test fun respostaSugeridaSoQuandoExiste() {
        assertEquals("Oi! Posso na quarta?", Anexos.respostaSugerida("Resumo: x\nData ou prazo: quarta\nResposta sugerida: \"Oi! Posso na quarta?\""))
        assertEquals(null, Anexos.respostaSugerida("Resumo: x"))
        assertEquals(null, Anexos.respostaSugerida("Resposta sugerida:  "))
    }

    @Test fun conversaExportadaDoWhatsApp() {
        val c = TextoDeArquivo.conversaDoZip(zip("Conversa do WhatsApp com Fulana.txt" to "22/12/2026 21:30 - Fulana: Oi\n22/12/2026 21:31 - Eu: Olá", "IMG-20261222-WA0009.jpg" to "x",
            "PTT-20261222-WA0004.opus" to "d", "PTT-20261220-WA0001.opus" to "a", "PTT-20261221-WA0002.opus" to "b", "PTT-20261222-WA0003.opus" to "c"))!!
        assertTrue(c.texto.contains("Eu: Olá"))
        assertEquals(listOf("PTT-20261221-WA0002.opus", "PTT-20261222-WA0003.opus", "PTT-20261222-WA0004.opus"), c.audios.map { it.first })
        assertEquals(null, TextoDeArquivo.conversaDoZip(zip("leia.txt" to "um texto qualquer")))
    }

    @Test fun conversaLongaFicaComOFim() {
        val t = TextoDeArquivo.fim((1..2000).joinToString("\n") { "22/12/2026 10:00 - A: mensagem $it" })
        assertTrue(t.length <= 14100 && t.endsWith("mensagem 2000") && t.lines()[1].startsWith("22/12/2026"))
    }

    @Test fun printInteiroNaoReduzEFotoGrandeReduz() {
        assertEquals(1f, Anexos.escala(1080, 2400), 0.001f)
        assertEquals(1280f / 3000f, Anexos.escala(4000, 3000), 0.001f)
        assertEquals(4096f / 9000f, Anexos.escala(1080, 9000), 0.001f)
    }
}
