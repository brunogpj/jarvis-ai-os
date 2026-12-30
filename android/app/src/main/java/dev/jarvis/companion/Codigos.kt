package dev.jarvis.companion

import java.time.LocalDate
import java.time.temporal.ChronoUnit

/** O que um código de barras ou QR quer dizer (0.25). Lógica pura, no aparelho: nada do que é lido aqui sai do celular. */
object Codigos {
    sealed class Lido
    data class Fiscal(val chave: String, val tipo: String, val uf: String, val mesAno: String, val cnpj: String, val serie: Int, val numero: Int, val link: String? = null) : Lido()
    data class Boleto(val linha: String, val valor: Double?, val vence: LocalDate?, val arrecadacao: Boolean) : Lido()
    data class Pix(val copiaECola: String, val valor: Double?, val nome: String) : Lido()
    data class Link(val url: String) : Lido()
    data class Outro(val texto: String) : Lido()

    fun ler(bruto: String, hoje: LocalDate = LocalDate.now()): Lido {
        val t = bruto.trim()
        if (t.startsWith("000201") && t.contains("br.gov.bcb.pix", true)) return pix(t)
        if (Regex("^https?://", RegexOption.IGNORE_CASE).containsMatchIn(t)) {
            val ch = Regex("""(?:chNFe|chCTe|chMDFe|chBPe|p)=(\d{6}[0-9A-Z]{12}\d{26})""").find(t)?.groupValues?.get(1)
            return ch?.let { fiscal(it, t) } ?: Link(t)
        }
        val semEspaco = t.replace(" ", "")
        if (Regex("""^\d{6}[0-9A-Z]{12}\d{26}$""").matches(semEspaco)) fiscal(semEspaco, null)?.let { return it }
        if (Regex("""^[\d\s.\-]+$""").matches(t)) {
            val d = t.filter { it.isDigit() }
            if (d.length == 44) { fiscal(d, null)?.let { return it }; boleto(d, hoje)?.let { return it } }
            if (d.length == 47 || d.length == 48) barrasDaLinha(d)?.let { b -> boleto(b, hoje)?.let { return it } }
        }
        return Outro(t)
    }

    /** Procura num texto solto (OCR) uma chave de 44 dígitos ou uma linha digitável, com os dígitos conferidos. */
    fun noTexto(texto: String, hoje: LocalDate = LocalDate.now()): Lido? =
        Regex("""\d(?:[ .\-]?\d){43,47}""").findAll(texto).map { ler(it.value, hoje) }.firstOrNull { it !is Outro }

    // ---- documentos fiscais: cUF(2) AAMM(4) CNPJ(14) mod(2) série(3) número(9) tpEmis(1) cNF(8) DV(1)
    private val MODELOS = mapOf("55" to "NF-e", "57" to "CT-e", "58" to "MDF-e", "63" to "BP-e", "65" to "NFC-e", "67" to "CT-e OS")
    private val UFS = mapOf("11" to "RO", "12" to "AC", "13" to "AM", "14" to "RR", "15" to "PA", "16" to "AP", "17" to "TO", "21" to "MA", "22" to "PI", "23" to "CE", "24" to "RN", "25" to "PB", "26" to "PE", "27" to "AL",
        "28" to "SE", "29" to "BA", "31" to "MG", "32" to "ES", "33" to "RJ", "35" to "SP", "41" to "PR", "42" to "SC", "43" to "RS", "50" to "MS", "51" to "MT", "52" to "GO", "53" to "DF")

    private fun fiscal(c: String, link: String?): Fiscal? {
        val tipo = MODELOS[c.substring(20, 22)] ?: return null
        val uf = UFS[c.substring(0, 2)] ?: return null
        val mes = c.substring(4, 6)
        if (mes.toInt() !in 1..12 || dvFiscal(c.take(43)) != c[43].digitToInt()) return null
        return Fiscal(c, tipo, uf, "$mes/20${c.substring(2, 4)}", c.substring(6, 20), c.substring(22, 25).toInt(), c.substring(25, 34).toInt(), link)
    }
    private fun somaMod11(d: String): Int { var peso = 2; var s = 0; for (ch in d.reversed()) { s += (ch.code - 48) * peso; peso = if (peso == 9) 2 else peso + 1 }; return s }
    fun dvFiscal(d43: String): Int { val r = 11 - somaMod11(d43) % 11; return if (r >= 10) 0 else r }
    fun cnpj(c: String): String = "${c.substring(0, 2)}.${c.substring(2, 5)}.${c.substring(5, 8)}/${c.substring(8, 12)}-${c.substring(12, 14)}"

    // ---- boletos
    private fun mod10(d: String): Int { var peso = 2; var s = 0; for (ch in d.reversed()) { val x = ch.digitToInt() * peso; s += x / 10 + x % 10; peso = 3 - peso }; return (10 - s % 10) % 10 }
    private fun dvBloco(d11: String, porMod10: Boolean): Int = if (porMod10) mod10(d11) else { val r = 11 - somaMod11(d11) % 11; if (r >= 10) 0 else r }

    private fun boleto(b: String, hoje: LocalDate): Boleto? {
        if (b[0] == '8') {                                     // conta de luz, água, telefone, tributo
            val m10 = b[2] == '6' || b[2] == '7'
            if (b[2] !in "6789" || dvBloco(b.take(3) + b.drop(4), m10) != b[3].digitToInt()) return null
            val v = if (b[2] == '6' || b[2] == '8') b.substring(4, 15).toLong() / 100.0 else null
            return Boleto((0..3).joinToString(" ") { val x = b.substring(it * 11, it * 11 + 11); x + "-" + dvBloco(x, m10) }, v?.takeIf { it > 0 }, null, true)
        }
        if (b[3] != '9' && b[3] != '0') return null
        val r = 11 - somaMod11(b.take(4) + b.drop(5)) % 11
        if ((if (r == 0 || r >= 10) 1 else r) != b[4].digitToInt()) return null
        val livre = b.substring(19)
        val c1 = b.take(4) + livre.take(5); val c2 = livre.substring(5, 15); val c3 = livre.substring(15, 25)
        fun par(c: String): String { val x = c + mod10(c); return x.take(5) + "." + x.drop(5) }
        return Boleto("${par(c1)} ${par(c2)} ${par(c3)} ${b[4]} ${b.substring(5, 19)}", (b.substring(9, 19).toLong() / 100.0).takeIf { it > 0 }, vencimento(b.substring(5, 9).toInt(), hoje), false)
    }

    /** O fator de vencimento chegou a 9999 em 21/02/2025 e recomeçou em 1000: das duas datas possíveis, vale a mais perto de hoje. */
    fun vencimento(fator: Int, hoje: LocalDate): LocalDate? {
        if (fator < 1000) return null
        val a = LocalDate.of(1997, 10, 7).plusDays(fator.toLong()); val b = LocalDate.of(2025, 2, 22).plusDays((fator - 1000).toLong())
        return if (Math.abs(ChronoUnit.DAYS.between(hoje, a)) <= Math.abs(ChronoUnit.DAYS.between(hoje, b))) a else b
    }

    private fun barrasDaLinha(d: String): String? {
        if (d.length == 48) return if (d[0] == '8') (0..3).joinToString("") { d.substring(it * 12, it * 12 + 11) } else null
        listOf(d.substring(0, 10), d.substring(10, 21), d.substring(21, 32)).forEach { if (mod10(it.dropLast(1)) != it.last().digitToInt()) return null }
        return d.take(4) + d[32] + d.substring(33, 47) + d.substring(4, 9) + d.substring(10, 20) + d.substring(21, 31)
    }

    // ---- Pix copia e cola (BR Code): campos id(2) tamanho(2) valor
    private fun pix(t: String): Lido {
        val c = HashMap<String, String>(); var i = 0
        try { while (i + 4 <= t.length) { val n = t.substring(i + 2, i + 4).toInt(); c[t.substring(i, i + 2)] = t.substring(i + 4, i + 4 + n); i += 4 + n } } catch (_: Exception) { return Outro(t) }
        return Pix(t, c["54"]?.toDoubleOrNull(), c["59"].orEmpty().trim())
    }
}
