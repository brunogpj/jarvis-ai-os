package dev.jarvis.companion

import dev.jarvis.companion.ZapFrases.Pedido
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ZapFrasesTest {
    private fun e(f: String) = ZapFrases.interpretar(f) as? Pedido.Enviar
    private fun r(f: String) = ZapFrases.interpretar(f) as? Pedido.Resumir

    @Test fun enviar() {
        for ((f, nome, texto) in listOf(
            Triple("Responde à Maria que chego em 10 minutos", "Maria", "Chego em 10 minutos"),
            Triple("manda uma mensagem para o João Pedro dizendo que o pão acabou, traz mais", "João Pedro", "O pão acabou, traz mais"),
            Triple("avisa no grupo da Família que já cheguei", "Família", "Já cheguei"),
            Triple("envia whatsapp pra Ana: Você vem hoje?", "Ana", "Você vem hoje"),
            Triple("Responda para a Maria que horas você chega", "Maria", "Horas você chega"),
            Triple("responde o João Pedro e diga que vamos resolver amanhã", "João Pedro", "Vamos resolver amanhã"),
            Triple("responda a Maria e fala: já estou indo", "Maria", "Já estou indo"),
            Triple("manda um bom dia para a Maria no whatsapp", "Maria", "Um bom dia"))) {
            assertEquals(f, nome, e(f)?.nome); assertEquals(f, texto, e(f)?.texto)
        }
    }

    @Test fun respondeEDigaEhPedidoClaroDeMensagem() {
        // 23/12: "responde o Fulano e diga que…" virava o nome "Fulano e diga", não casava com ninguém e caía no modelo.
        assertEquals(true, e("responde o João Pedro e diga que vamos resolver")?.explicito)
        assertEquals(false, e("responde a pergunta que eu fiz")?.explicito)
        assertEquals("Ana e Bia", e("responde a Ana e Bia que já vou")?.nome)
    }

    @Test fun oQueAlguemFalou() {
        assertEquals(Pedido.Resumir("tia Ana", true), r("o que a tia Ana falou no WhatsApp"))
        assertEquals(Pedido.Resumir("tia Ana", true), r("vejo que a tia Ana falou no WhatsApp dela"))
        assertEquals(Pedido.Resumir("Maria", false), r("o que a Maria disse?"))
        assertNull(ZapFrases.interpretar("o que você disse"))
    }

    @Test fun resumirEQuem() {
        assertEquals("Família", r("resume o grupo da Família")?.nome)
        assertEquals("Maria", r("o que falaram no grupo da Maria no WhatsApp?")?.nome)
        assertEquals("Maria Silva", r("Jarvis, lê as mensagens da Maria Silva")?.nome)
        for (f in listOf("quem me mandou mensagem?", "tenho mensagens no WhatsApp?", "lê as mensagens do WhatsApp", "chegou alguma mensagem")) assertTrue(f, ZapFrases.interpretar(f) is Pedido.Quem)
    }

    @Test fun oQueNaoEDoWhatsApp() {
        for (f in listOf("que horas são", "fala para mim que horas são", "manda um email para a Maria dizendo oi", "resume meus emails", "leia um versículo", "sim", "toca Legião Urbana",
            "quanto gastei hoje", "me avisa quando eu chegar em casa", "resume a conversa", "abre o WhatsApp", "quem me mandou email?", "agenda reunião com o João amanhã às 10", "rota para a Praça da Liberdade", "liga a lanterna"))
            assertEquals(f, null, ZapFrases.interpretar(f))
        // Sem citar WhatsApp e sem conversa com esse nome, o pedido segue ao servidor (casar devolve vazio).
        assertEquals(false, r("resume as notícias de hoje")?.explicito ?: false)
        assertEquals(emptyList<String>(), ZapFrases.casar("noticias de hoje", listOf("Maria", "Família")))
    }

    @Test fun nomes() {
        val n = listOf("Maria Silva", "Mariana", "Maria Souza", "Família")
        assertEquals(listOf("Maria Silva", "Maria Souza"), ZapFrases.casar("maria", n))
        assertEquals(listOf("Maria Souza"), ZapFrases.casar("Maria Souza", n))
        assertEquals(listOf("Família"), ZapFrases.casar("grupo da familia", n))
        assertEquals("Família", ZapFrases.nomeConversa("Família (3 mensagens): Ana", true))
        assertEquals("Ana: loja", ZapFrases.nomeConversa("Ana: loja", false))
    }

    @Test fun audio() {
        assertTrue(ZapFrases.ehAudio("🎤 Mensagem de voz (0:05)")); assertEquals(65, ZapFrases.segundos("🎤 Mensagem de voz (1:05)"))
        assertEquals(false, ZapFrases.ehAudio("Te mando uma mensagem de voz depois")); assertEquals(null, ZapFrases.segundos("🎤 Mensagem de voz"))
    }

    @Test fun confirmacao() {
        assertTrue(ZapFrases.ehSim("Sim.")); assertTrue(ZapFrases.ehNao("Não"))
        for (f in listOf("sim, mas muda para 20 minutos", "acho que sim", "sim não sei")) assertEquals(f, false, ZapFrases.ehSim(f))
    }

    @Test fun contatoNaoSalvoViraOFinalDoNumero() {
        assertEquals("o número final 1234", ZapFrases.falado("+55 31 90000-1234"))
        assertEquals("Maria", ZapFrases.falado("Maria"))
        assertEquals("Turma 2026", ZapFrases.falado("Turma 2026"))
        assertEquals(listOf("+55 31 90000-1234"), ZapFrases.casar("número final 1234", listOf("+55 31 90000-1234", "Maria")))
    }
}
