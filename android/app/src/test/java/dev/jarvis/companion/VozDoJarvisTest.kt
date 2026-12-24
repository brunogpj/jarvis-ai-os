package dev.jarvis.companion

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class VozDoJarvisTest {
    @Test fun respostaComumSaiNaVozDoJarvis() { assertTrue(Conversa.usaVozDoJarvis("c123", false)); assertTrue(Conversa.usaVozDoJarvis("amy0", false)) }
    @Test fun whatsappAmostraEViagemFicamNoCelular() {
        assertFalse(Conversa.usaVozDoJarvis("c123", true)); assertFalse(Conversa.usaVozDoJarvis("tabc", false)); assertFalse(Conversa.usaVozDoJarvis("vabc", false))
    }
    @Test fun esperaCresceComOTexto() { assertTrue(Conversa.esperaDaVoz(50) < 13000L); assertTrue(Conversa.esperaDaVoz(2000) > 40000L) }
}
