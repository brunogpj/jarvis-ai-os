package dev.jarvis.companion

import dev.jarvis.companion.LinhaDoTempo.Alerta
import dev.jarvis.companion.LinhaDoTempo.Evento
import org.junit.Assert.*
import org.junit.Test

class HojeECofreTest {
    @Test fun `o dia sai em ordem, so com o que e de hoje`() {
        val itens = LinhaDoTempo.doDia(
            listOf(Evento("30/12 10:30", "Reunião", "Sala 2"), Evento("31/12 09:00", "Amanhã"), Evento("30/12 00:00", "Recesso", diaTodo = true)),
            listOf(Alerta(8, 0, listOf(1, 2, 3, 4, 5), "Bruno, lembre-se de marcar o ponto de início da jornada de trabalho.", false),
                Alerta(20, 0, listOf(1), "Só segunda", false), Alerta(21, 0, emptyList(), "Boa noite, Bruno. Faça o fechamento", true),
                Alerta(15, 0, emptyList(), "Ligar para a escola", false, "2026-12-30"), Alerta(16, 0, emptyList(), "De outro dia", false, "2027-01-02")),
            "30/12", "2026-12-30", 3)
        assertEquals(listOf("Recesso", "Ponto de entrada", "Reunião", "Ligar para a escola", "Resumo da noite"), itens.map { it.titulo })
        assertEquals(listOf(-1, 480, 630, 900, 1260), itens.map { it.min })
    }

    @Test fun `titulo curto do alerta`() {
        fun t(s: String, d: Boolean = false) = LinhaDoTempo.tituloDoAlerta(s, d)
        assertEquals("Ponto: saída para o almoço", t("Bruno, lembre-se de marcar o ponto de início do intervalo de almoço."))
        assertEquals("Ponto: volta do almoço", t("Bruno, lembre-se de marcar o ponto de retorno do intervalo de almoço."))
        assertEquals("Ponto de saída", t("Bruno, lembre-se de marcar o ponto de fim da jornada de trabalho."))
        assertEquals("Metas da semana", t("Metas da semana: três coisas para fazer"))
        assertTrue(t("Sugira um tema de post para esta semana sobre automação e tecnologia", true).length <= 45)
    }

    @Test fun `quanto falta`() {
        assertEquals("Agora", LinhaDoTempo.falta(600, 600)); assertEquals("Em 45 min", LinhaDoTempo.falta(645, 600))
        assertEquals("Em 2 h", LinhaDoTempo.falta(720, 600)); assertEquals("Em 1 h 18 min", LinhaDoTempo.falta(678, 600))
    }

    @Test fun `tapa todo valor em reais e deixa o resto`() {
        assertEquals("Livre hoje: R$ ••••. Vence dia 10.", Cofre.tapar("Livre hoje: R$ 1.234,56. Vence dia 10."))
        assertEquals("Previsão de R$ ••••", Cofre.tapar("Previsão de R$\u00A0-20,50"))
        assertEquals("Você tem •••• reais em 2 contas", Cofre.tapar("Você tem 1.500 reais em 2 contas"))
        assertFalse(Cofre.temValor("Reunião às 10h30 na sala 2")); assertFalse(Cofre.tapar("R$ 9,99 e R$ 1").contains(Regex("\\d")))
    }

    @Test fun `consulta pede digital, lancamento nao`() {
        listOf("Quanto tenho livre", "como está minha carteira", "quanto gastei essa semana", "saldo do voucher", "relatório dos meus investimentos").forEach { assertTrue(it, Cofre.ehConsulta(it)) }
        listOf("gastei 35 reais no mercado no débito", "Que horas são", "paguei a conta Internet", "me conta uma história").forEach { assertFalse(it, Cofre.ehConsulta(it)) }
    }

    @Test fun `fecha sozinho depois de dois minutos ou se o relogio voltar`() {
        assertFalse(Cofre.expirou(1000, 1000 + 119_000)); assertTrue(Cofre.expirou(1000, 1000 + 120_000)); assertTrue(Cofre.expirou(5000, 1000))
    }
}
