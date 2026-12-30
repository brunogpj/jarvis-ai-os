package dev.jarvis.companion

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import android.widget.Toast
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/**
 * Cofre (0.24.0): os valores do dono só aparecem depois da digital (ou do PIN do aparelho). Pedido dele: com o telefone aberto na mão de outra
 * pessoa, saldo e investimentos não podem estar a um toque. Fecha sozinho ao sair do app e depois de 2 min sem toque na tela.
 *
 * O que ele NÃO cobre: quem pergunta em voz alta ("quanto tenho livre") ainda ouve a resposta. É proteção de tela, não cifra.
 */
object Cofre {
    var aberto by mutableStateOf(false)
        private set
    private var ultimoToque = 0L
    const val OCIOSO_MS = 120_000L

    fun tocou() { ultimoToque = System.currentTimeMillis() }
    fun fechar(a: Activity? = null) { aberto = false; miniatura(a) }
    fun verificar(a: Activity?) { if (aberto && expirou(ultimoToque, System.currentTimeMillis())) fechar(a) }

    /** Relógio que andou para trás também fecha: na dúvida, fechado. */
    fun expirou(ultimo: Long, agora: Long): Boolean = agora - ultimo >= OCIOSO_MS || agora < ultimo

    fun atividade(ctx: Context): Activity? { var c: Context? = ctx; while (c is ContextWrapper) { if (c is Activity) return c; c = c.baseContext }; return null }

    /** Com o cofre aberto, a miniatura dos apps recentes não guarda a foto dos valores (Android 13+). */
    private fun miniatura(a: Activity?) { if (Build.VERSION.SDK_INT >= 33) a?.setRecentsScreenshotEnabled(!aberto) }

    /** Roda `depois` com o cofre aberto; se está fechado, pede a digital antes. Sem bloqueio de tela no aparelho, continua fechado e diz por quê. */
    fun abrir(ctx: Context, motivo: String = "Mostrar os seus valores", depois: () -> Unit = {}) {
        if (aberto) { tocou(); depois(); return }
        val a = atividade(ctx) ?: return
        fun dizer(t: String) = Toast.makeText(a, t, Toast.LENGTH_LONG).show()
        if (Build.VERSION.SDK_INT < 30) { dizer("A proteção por digital precisa do Android 11 ou mais novo."); return }
        val aceitos = BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL
        if (a.getSystemService(BiometricManager::class.java)?.canAuthenticate(aceitos) != BiometricManager.BIOMETRIC_SUCCESS) {
            dizer("Cadastre uma digital ou um PIN no celular para ver os valores."); return
        }
        BiometricPrompt.Builder(a).setTitle("Jarvis").setSubtitle(motivo).setAllowedAuthenticators(aceitos).setConfirmationRequired(false).build()
            .authenticate(CancellationSignal(), a.mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(r: BiometricPrompt.AuthenticationResult?) {
                    aberto = true; tocou(); miniatura(a); Config.evento(a, "cofre: aberto"); depois()
                }
                override fun onAuthenticationError(codigo: Int, m: CharSequence?) { Config.evento(a, "cofre: não abriu (código $codigo)") }
            })
    }

    private val VALOR = Regex("""R\$[\s\u00A0]*-?[\s\u00A0]*\d[\d.]*(,\d{1,2})?|\b\d[\d.]*(,\d{1,2})?(?=\s+(reais|real)\b)""", RegexOption.IGNORE_CASE)
    const val TAPADO = "R$ ••••"
    fun temValor(t: String): Boolean = VALOR.containsMatchIn(t)
    fun tapar(t: String): String = VALOR.replace(t) { if (it.value.startsWith("R", true)) TAPADO else "••••" }

    private val CONSULTA = Regex("""\b(livre|saldos?|investi\w*|patrim\w+|carteira|aport\w+|reserva de emerg\w+|minha reserva|caderneta|gastos|fatura|quanto (eu )?(gastei|recebi|falta|devo|tenho)|rendimentos?|rendendo|fiis?|cofrinho|swile|voucher|minhas metas)\b""", RegexOption.IGNORE_CASE)
    /** Pergunta cuja resposta traz números dele. Lançar um gasto ("gastei 35 no mercado") não é consulta e segue sem digital. */
    fun ehConsulta(frase: String): Boolean = CONSULTA.containsMatchIn(frase)
}
