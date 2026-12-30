package dev.jarvis.companion

/** O dia em ordem, montado no aparelho com o que o painel já traz (0.24.0). Lógica pura, sem Android, para ter teste. */
object LinhaDoTempo {
    /** `min` = minutos desde a meia-noite; -1 = dia todo. */
    data class Item(val min: Int, val titulo: String, val sub: String = "", val compromisso: Boolean = false)
    data class Alerta(val hora: Int, val minuto: Int, val dias: List<Int>, val texto: String, val dinamico: Boolean, val data: String = "")
    /** `inicio` no formato do servidor: "dd/MM HH:mm". */
    data class Evento(val inicio: String, val titulo: String, val local: String = "", val diaTodo: Boolean = false)

    /** `semana`: 0 = domingo, como no servidor. `dia`: "dd/MM"; `iso`: "yyyy-MM-dd" (alerta de uma vez só traz a data). */
    fun doDia(eventos: List<Evento>, alertas: List<Alerta>, dia: String, iso: String, semana: Int): List<Item> {
        val a = alertas.filter { if (it.data.isNotBlank()) it.data == iso else it.dias.isEmpty() || semana in it.dias }
            .map { Item(it.hora * 60 + it.minuto, tituloDoAlerta(it.texto, it.dinamico)) }
        val e = eventos.filter { it.inicio.startsWith(dia) }.map { Item(if (it.diaTodo) -1 else minutos(it.inicio), it.titulo, it.local, true) }
        return (a + e).distinct().sortedWith(compareBy({ it.min }, { !it.compromisso }))
    }

    private fun minutos(inicio: String): Int {
        val m = Regex("""(\d{1,2}):(\d{2})""").find(inicio) ?: return -1
        return m.groupValues[1].toInt() * 60 + m.groupValues[2].toInt()
    }

    /** O alerta guarda a frase falada (ou o pedido feito ao Jarvis); na linha do tempo cabe só o nome da coisa. */
    fun tituloDoAlerta(texto: String, dinamico: Boolean): String {
        val t = texto.trim().replace(Regex("""^Bruno,\s*""", RegexOption.IGNORE_CASE), "").replace(Regex("""^lembrete:\s*""", RegexOption.IGNORE_CASE), "")
        val b = t.lowercase()
        if (b.contains("marcar o ponto")) return when {
            b.contains("retorno") -> "Ponto: volta do almoço"
            b.contains("intervalo") -> "Ponto: saída para o almoço"
            b.contains("fim da jornada") -> "Ponto de saída"
            else -> "Ponto de entrada"
        }
        if (dinamico) {
            if (b.startsWith("bom dia")) return "Resumo da manhã"
            if (b.startsWith("boa noite")) return "Resumo da noite"
            if (b.contains("e-mails")) return "E-mails e notícias"
        }
        val cabeca = t.substringBefore(":")
        if (cabeca.length < t.length && cabeca.length in 4..42) return cabeca
        return encurtar(t.replaceFirstChar { it.uppercase() }, 44)
    }

    fun encurtar(t: String, n: Int): String = if (t.length <= n) t.trimEnd('.') else t.take(n).substringBeforeLast(' ').trimEnd(',', '.', ';') + "…"
    fun hora(min: Int): String = if (min < 0) "dia todo" else String.format(java.util.Locale.ROOT, "%02d:%02d", min / 60, min % 60)
    fun falta(min: Int, agora: Int): String {
        val d = min - agora
        return when { d <= 0 -> "Agora"; d < 60 -> "Em $d min"; d % 60 == 0 -> "Em ${d / 60} h"; else -> "Em ${d / 60} h ${d % 60} min" }
    }
}
