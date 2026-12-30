package dev.jarvis.companion

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

/** Exemplos públicos (manual da NF-e e o boleto de exemplo dos manuais de cobrança). */
class CodigosTest {
    private val nota = "35080599999090910270550010000000015180051273"
    private val barras = "00193373700000001000500940144816060680935031"
    private val linha = "00190.50095 40144.816069 06809.350314 3 37370000000100"
    private val em2007 = LocalDate.of(2007, 12, 1)

    @Test fun `chave de nota vira tipo, estado, serie e numero`() {
        val f = Codigos.ler(nota) as Codigos.Fiscal
        assertEquals(listOf("NF-e", "SP", "05/2008", 1, 1), listOf(f.tipo, f.uf, f.mesAno, f.serie, f.numero))
        assertEquals("99.999.090/9102-70", Codigos.cnpj(f.cnpj))
        val cte43 = "3126121111111100011157001000012345100000001"
        assertEquals("CT-e", (Codigos.ler(cte43 + Codigos.dvFiscal(cte43)) as Codigos.Fiscal).tipo)
    }
    @Test fun `chave com CNPJ de letras e aceita e confere o digito`() {
        val c43 = "31260712ABC34501DE35550010000012341000012345".take(43); val c = c43 + Codigos.dvFiscal(c43)
        assertEquals("12.ABC.345/01DE-35", Codigos.cnpj((Codigos.ler(c) as Codigos.Fiscal).cnpj))
        assertTrue(Codigos.ler(c43 + (Codigos.dvFiscal(c43) + 1) % 10) is Codigos.Outro)
    }
    @Test fun `leitura longa e dividida sem perder palavra`() {
        val t = (1..900).joinToString(" ") { "Frase número $it." }; val p = Leitura.partes(t)
        assertTrue(p.size > 5 && p.all { it.length <= 1500 }); assertEquals(t, p.joinToString(" ")); assertEquals(listOf("oi"), Leitura.partes("oi"))
    }
    @Test fun `digito errado nao passa`() {
        assertTrue(Codigos.ler(nota.dropLast(1) + "4") is Codigos.Outro)
        assertTrue(Codigos.ler(barras.replaceRange(43, 44, "2"), em2007) is Codigos.Outro)
    }
    @Test fun `boleto pelas barras e pela linha da o mesmo`() {
        val b = Codigos.ler(barras, em2007) as Codigos.Boleto
        assertEquals(linha, b.linha); assertEquals(1.0, b.valor!!, 0.001); assertEquals(LocalDate.of(2007, 12, 31), b.vence)
        assertEquals(b, Codigos.ler(linha, em2007)); assertEquals(b, Codigos.noTexto("Pague até o vencimento\n$linha\nBanco", em2007))
    }
    @Test fun `fator de vencimento recomecado em 2025`() {
        val h = LocalDate.of(2026, 12, 30)
        assertEquals(LocalDate.of(2025, 2, 22), Codigos.vencimento(1000, h)); assertEquals(LocalDate.of(2025, 2, 21), Codigos.vencimento(9999, h)); assertNull(Codigos.vencimento(0, h))
    }
    @Test fun `pix copia e cola e link com chave`() {
        val p = Codigos.ler("00020126330014br.gov.bcb.pix0111abcdefghijk520400005303986540510.005802BR5913LOJA FICTICIA6009SAO PAULO62070503***6304ABCD") as Codigos.Pix
        assertEquals(10.0, p.valor!!, 0.001); assertEquals("LOJA FICTICIA", p.nome)
        assertEquals(nota, (Codigos.ler("https://exemplo.gov.br/qr?chNFe=$nota&x=1") as Codigos.Fiscal).chave)
        assertTrue(Codigos.ler("https://exemplo.com") is Codigos.Link)
    }
}
