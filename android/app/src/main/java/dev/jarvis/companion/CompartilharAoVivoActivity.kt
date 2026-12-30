package dev.jarvis.companion

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.widget.Toast

/**
 * "Compartilhar → Jarvis ao vivo" (0.18.1; na 0.20, qualquer arquivo e mais de um): recebe o conteúdo de QUALQUER app e entrega à conversa
 * ao vivo. Exportada de propósito (é o alvo do Compartilhar), por isso só faz duas coisas: lê o conteúdo e abre a tela SEM iniciar sessão
 * nem enviar — quem envia é o dono, nunca outro app. O conteúdo fica só no aparelho até lá.
 */
open class CompartilharAoVivoActivity : Activity() {
    protected open val paraChat = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val i = intent
        Thread {      // foto grande ou arquivo do Drive levam segundos: ler na thread principal travaria a tela
            val erros = ArrayList<String>()
            val lidos = try { receber(i, erros) } catch (e: Exception) { erros += "Não consegui ler o que foi compartilhado."; emptyList() }
            Config.evento(this, (if (paraChat) "chat" else "ao vivo") + ": compartilhado recebido (${lidos.size} anexo(s) ${lidos.joinToString { it.mime }}${if (erros.isEmpty()) "" else "; ${erros.size} recusado(s)"})")
            runOnUiThread {
                erros.firstOrNull()?.let { Toast.makeText(applicationContext, it, Toast.LENGTH_LONG).show() }
                if (paraChat) {
                    lidos.forEach { a -> val x = Anexos.excede(Anexos.doChat, a); if (x == null) Anexos.doChat.add(a) else { Anexos.descartar(a); Toast.makeText(applicationContext, x, Toast.LENGTH_LONG).show() } }
                    startActivity(Intent(this, MainActivity::class.java).putExtra("aba", dev.jarvis.companion.ui.Aba.CHAT).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP))
                } else {
                    AoVivoActivity.pendentes.addAll(lidos)
                    startActivity(Intent(this, AoVivoActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
                }
                finish()
            }
        }.start()
    }

    private fun receber(i: Intent, erros: MutableList<String>): List<Anexo> {
        val uris: List<Uri> = when (i.action) {
            Intent.ACTION_SEND -> listOfNotNull(if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java) else @Suppress("DEPRECATION") i.getParcelableExtra(Intent.EXTRA_STREAM))
            Intent.ACTION_SEND_MULTIPLE -> (if (Build.VERSION.SDK_INT >= 33) i.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java) else @Suppress("DEPRECATION") i.getParcelableArrayListExtra(Intent.EXTRA_STREAM)).orEmpty()
            else -> return emptyList()
        }
        if (uris.size > Anexos.MAX) erros += "São até ${Anexos.MAX} anexos por mensagem; peguei os primeiros."
        val out = ArrayList<Anexo>()
        uris.take(Anexos.MAX).forEach { u -> val r = Anexos.ler(this, u, externo = true); out += r.todos; r.erro?.let { erros += it; Config.evento(this, "compartilhar: recusado (${i.type})") } }
        val assunto = i.getStringExtra(Intent.EXTRA_SUBJECT)?.trim().orEmpty()
        val texto = i.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        // A legenda que acompanha a conversa exportada ("O histórico da conversa foi anexado…") não é conteúdo.
        if (texto.isNotEmpty() && !Anexos.ehConversa(out) && out.size < Anexos.MAX) out += Anexos.deTexto("Texto compartilhado", if (assunto.isNotEmpty()) "$assunto\n$texto" else texto)
        return out
    }
}

/** "Compartilhar → Jarvis": o mesmo, mas deixa o conteúdo na caixa de mensagem do Chat. */
class CompartilharChatActivity : CompartilharAoVivoActivity() { override val paraChat = true }
