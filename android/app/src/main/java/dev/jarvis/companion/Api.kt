package dev.jarvis.companion

import android.content.Context
import android.os.Build
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Conversa com o doPost do Jarvis (Apps Script). O /exec responde 302 e o segundo salto às vezes dá 404 DEPOIS de o
 * pedido ter sido processado (medido em 2026): por isso toda chamada daqui é idempotente e quem chama repete (ver AckQueue).
 */
object Api {
    /** POST com o token do pareamento. Devolve o JSON da resposta, ou null se não deu para falar com o servidor. */
    fun post(ctx: Context, corpo: JSONObject, leituraMs: Int = 30000, connectMs: Int = 15000): JSONObject? {
        val url = Config.url(ctx) ?: return null
        val token = Config.token(ctx) ?: return null
        return try {
            corpo.put("token", token)
            val c = URL(url).openConnection() as HttpURLConnection
            c.requestMethod = "POST"
            c.doOutput = true
            c.connectTimeout = connectMs
            c.readTimeout = leituraMs
            c.instanceFollowRedirects = true
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(corpo.toString().toByteArray(Charsets.UTF_8)) }
            val ok = c.responseCode in 200..299
            val texto = (if (ok) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            c.disconnect()
            if (!ok) null else JSONObject(texto)
        } catch (e: Exception) {
            null
        }
    }

    fun registrar(ctx: Context, fcmToken: String): Boolean {
        val r = post(ctx, JSONObject()
            .put("action", "android_registrar")
            .put("fcm_token", fcmToken)
            .put("fcm_project", Config.projectId(ctx))
            .put("modelo", "${Build.MANUFACTURER} ${Build.MODEL}")
            .put("android", Build.VERSION.RELEASE)
            .put("app", BuildConfigVersao.NOME))
        return r?.optBoolean("ok") == true
    }

    // Ack precisa ser rápido: o MIUI suspende processos em background em ~20 s após o FCM.
    fun ack(ctx: Context, id: String, estado: String, detalhe: String): Boolean {
        val r = post(ctx, JSONObject()
            .put("action", "android_ack").put("id", id).put("estado", estado).put("detalhe", detalhe),
            leituraMs = 8000, connectMs = 6000)
        if (r?.optBoolean("ok") == true) return true
        // Recusa definitiva (id/estado que o servidor nunca aceitará, ex.: "cb_…" do retorno da notificação interativa):
        // dar o item por entregue, senão ele trava a fila inteira para sempre (achado em 11/11, 60+ confirmações paradas).
        val erro = r?.optString("erro") ?: ""
        return erro == "id inválido" || erro == "estado inválido"
    }
}

/** A versão do app, tirada do Gradle: escrita à mão aqui, ficou em 0.22.2 até a 0.23.0 e a tela mostrava a versão errada. */
object BuildConfigVersao { const val NOME = BuildConfig.VERSION_NAME }
