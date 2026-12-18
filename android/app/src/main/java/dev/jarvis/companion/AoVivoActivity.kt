package dev.jarvis.companion

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

/**
 * Ao vivo (0.18, 18/12/2026): conversa por voz em tempo real com o Jarvis (Gemini Live 1 / Duplex), aberta pelo orbe do Chat.
 *
 * Por que no app: o web app do Apps Script roda num iframe sem `microphone` no allow; ali o navegador nunca libera o microfone.
 * Aqui a página assets/aovivo/index.html roda num WebView servido por WebViewAssetLoader (https, contexto seguro, exigido pelo
 * getUserMedia) e fala direto com o Gemini por WebRTC. O token temporário vem do servidor (rota android_live, token do app):
 * a chave do Gemini nunca chega ao aparelho. As ferramentas (só leitura) também passam pela rota, via ponte JarvisNativo.
 */
class AoVivoActivity : ComponentActivity() {
    private lateinit var web: WebView
    private var pedidoPendente: PermissionRequest? = null
    private var alto: Boolean = false

    private val pedirPermissoes = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { _ ->
        pedidoPendente?.let { responder(it) }
        pedidoPendente = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.statusBarColor = 0xFF0B0D1A.toInt(); window.navigationBarColor = 0xFF0B0D1A.toInt()
        val loader = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web = WebView(this)
        web.setBackgroundColor(0xFF0B0D1A.toInt())
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.settings.allowFileAccess = false
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, req: WebResourceRequest): WebResourceResponse? = loader.shouldInterceptRequest(req.url)
            // A ponte JarvisNativo só pode servir à página do próprio app: qualquer navegação para fora é barrada.
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean = req.url.host != "appassets.androidplatform.net"
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    val faltam = mutableListOf<String>()
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE in request.resources && !tem(Manifest.permission.RECORD_AUDIO)) faltam += Manifest.permission.RECORD_AUDIO
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE in request.resources && !tem(Manifest.permission.CAMERA)) faltam += Manifest.permission.CAMERA
                    if (faltam.isEmpty()) responder(request) else { pedidoPendente = request; pedirPermissoes.launch(faltam.toTypedArray()) }
                }
            }
        }
        web.addJavascriptInterface(Ponte(), "JarvisNativo")
        setContentView(web)
        alternarAltoFalante(true)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { sair() }
        })
        Config.evento(this, "ao vivo: tela aberta")
        web.loadUrl("https://appassets.androidplatform.net/assets/aovivo/index.html")
    }

    private fun tem(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED

    private fun responder(req: PermissionRequest) {
        val ok = req.resources.filter {
            (it == PermissionRequest.RESOURCE_AUDIO_CAPTURE && tem(Manifest.permission.RECORD_AUDIO)) ||
                (it == PermissionRequest.RESOURCE_VIDEO_CAPTURE && tem(Manifest.permission.CAMERA))
        }
        if (ok.isEmpty()) req.deny() else req.grant(ok.toTypedArray())
    }

    /** O WebRTC põe o áudio em modo de chamada, que no Redmi sai pelo fone de ouvido do aparelho: força o alto-falante. */
    private fun alternarAltoFalante(ligar: Boolean) {
        try {
            val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
            if (Build.VERSION.SDK_INT >= 31) {
                if (ligar) am.availableCommunicationDevices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }?.let { alto = am.setCommunicationDevice(it) }
                else if (alto) am.clearCommunicationDevice()
            } else {
                @Suppress("DEPRECATION")
                am.isSpeakerphoneOn = ligar
            }
        } catch (_: Exception) {}
    }

    /** Encerra no Google ANTES de fechar (senão o Duplex continua cobrando até a ociosidade); fecha de qualquer jeito em 5 s. */
    private fun sair() {
        web.evaluateJavascript("window.lvSair ? (window.lvSair(), 'ok') : 'sem'") { r -> if (r?.contains("sem") == true) finish() }
        web.postDelayed({ if (!isFinishing) finish() }, 5000)
    }

    override fun onDestroy() {
        alternarAltoFalante(false)
        try { web.evaluateJavascript("window.lvSair && window.lvSair()", null) } catch (_: Exception) {}
        web.destroy()
        super.onDestroy()
    }

    inner class Ponte {
        /** op: iniciar | ferramenta | fim. Roda fora da thread de UI e responde chamando window.__nativo(id, json). */
        @JavascriptInterface
        fun pedir(id: String, op: String, json: String) {
            if (op !in setOf("iniciar", "ferramenta", "fim")) return
            Thread {
                val corpo = try { JSONObject(json) } catch (_: Exception) { JSONObject() }
                corpo.put("action", "android_live").put("op", op)
                // O /exec às vezes perde a resposta (302 → 404): tenta de novo. Todas as ops são seguras de repetir
                // (iniciar cria outra interação sem custo; ferramenta só lê; fim é deduplicado no servidor).
                var r: JSONObject? = null
                for (i in 0 until (if (op == "fim") 3 else 2)) {
                    r = Api.post(applicationContext, JSONObject(corpo.toString()), leituraMs = 45000)
                    if (r != null) break
                }
                if (op == "iniciar") Config.evento(applicationContext, "ao vivo: " + if (r?.optBoolean("ok") == true) "sessão aberta (${r.optString("modelo")})" else "falhou: ${when { r == null -> "sem resposta"; !r.has("ok") -> "servidor sem a rota android_live"; else -> r.optString("erro") }}")
                val resp = r?.toString() ?: JSONObject().put("ok", false).put("erro", "sem conexão com o Jarvis").toString()
                runOnUiThread {
                    if (!isDestroyed) web.evaluateJavascript("window.__nativo(${JSONObject.quote(id)}, ${JSONObject.quote(resp)})", null)
                }
            }.start()
        }

        @JavascriptInterface
        fun fechar() { runOnUiThread { finish() } }
    }
}
