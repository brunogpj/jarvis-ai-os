package dev.jarvis.companion

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Base64
import org.json.JSONObject
import java.io.ByteArrayOutputStream

/**
 * "Compartilhar → Jarvis Ao vivo" (0.18.1, 18/12/2026): recebe um print, uma foto ou um texto de QUALQUER app (WhatsApp, navegador,
 * Galeria) e entrega à conversa ao vivo. Exportada de propósito (é o alvo do Compartilhar), por isso só faz duas coisas: lê o conteúdo
 * e abre a AoVivoActivity (não exportada) SEM iniciar sessão — quem inicia é o toque do dono em Começar, nunca outro app.
 * O conteúdo fica só no aparelho até a página mandá-lo ao Gemini.
 */
class CompartilharAoVivoActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        try { receber(intent) } catch (e: Exception) { Config.evento(this, "ao vivo: compartilhar falhou (${e.javaClass.simpleName})") }
        startActivity(Intent(this, AoVivoActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
        finish()
    }

    private fun receber(i: Intent) {
        if (i.action != Intent.ACTION_SEND) return
        val texto = (i.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString() ?: "").trim().take(4000)
        val assunto = i.getStringExtra(Intent.EXTRA_SUBJECT)?.trim().orEmpty()
        val uri: Uri? = if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                        else @Suppress("DEPRECATION") i.getParcelableExtra(Intent.EXTRA_STREAM)
        val tipo = i.type ?: ""
        if (uri != null && tipo.startsWith("image/")) {
            val dataUrl = imagemPequena(uri)
            if (dataUrl != null) {
                AoVivoActivity.pendentes += JSONObject().put("tipo", "imagem").put("dataUrl", dataUrl).put("legenda", texto)
                Config.evento(this, "ao vivo: imagem compartilhada recebida")
                return
            }
        }
        if (uri != null && tipo.startsWith("text/") && texto.isEmpty()) {
            val lido = contentResolver.openInputStream(uri)?.use { it.readBytes().take(16000).toByteArray().toString(Charsets.UTF_8) }.orEmpty()
            if (lido.isNotBlank()) { AoVivoActivity.pendentes += JSONObject().put("tipo", "texto").put("texto", lido.take(4000)); return }
        }
        if (texto.isNotEmpty()) {
            AoVivoActivity.pendentes += JSONObject().put("tipo", "texto").put("texto", if (assunto.isNotEmpty()) "$assunto\n$texto" else texto)
            Config.evento(this, "ao vivo: texto compartilhado recebido (${texto.length} car.)")
        }
    }

    /** Reduz a imagem no aparelho (lado maior até 1600 px, JPEG 80) antes de passar à página, que reduz de novo para o quadro da Live. */
    private fun imagemPequena(uri: Uri): String? {
        val op = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, op) }
        if (op.outWidth <= 0) return null
        var amostra = 1
        while (maxOf(op.outWidth, op.outHeight) / amostra > 3200) amostra *= 2
        val bmp = contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = amostra }) } ?: return null
        val k = minOf(1f, 1600f / maxOf(bmp.width, bmp.height))
        val final = if (k < 1f) Bitmap.createScaledBitmap(bmp, (bmp.width * k).toInt(), (bmp.height * k).toInt(), true) else bmp
        val saida = ByteArrayOutputStream()
        final.compress(Bitmap.CompressFormat.JPEG, 80, saida)
        return "data:image/jpeg;base64," + Base64.encodeToString(saida.toByteArray(), Base64.NO_WRAP)
    }
}
