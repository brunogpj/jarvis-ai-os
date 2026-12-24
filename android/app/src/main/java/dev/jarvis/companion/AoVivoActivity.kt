package dev.jarvis.companion

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.media.AudioAttributes
import java.util.Locale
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
    private var paginaPronta = false
    private lateinit var anexador: Anexador
    /** Anexos que a página conhece pelo id: o arquivo fica no Kotlin, a página só recebe nome, tipo e prévia. */
    private val anexos = java.util.concurrent.ConcurrentHashMap<String, Anexo>()

    // MODO ECONÔMICO (19/12): ouvir e falar com o próprio celular (grátis); cada frase vai ao Jarvis por android_conversa.
    private var reconhecedor: SpeechRecognizer? = null
    private var ouvirId: String? = null
    private var tts: TextToSpeech? = null
    private var ttsPronto = false
    private var falarId: String? = null

    companion object {
        /** O que chegou pelo Compartilhar (CompartilharAoVivoActivity) e ainda não foi entregue à página. Só o próprio app escreve aqui. */
        val pendentes: MutableList<Anexo> = java.util.Collections.synchronizedList(mutableListOf())
        const val EXTRA_AUTO = "auto"
    }

    private val pedirPermissoes = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { _ ->
        pedidoPendente?.let { responder(it) }
        pedidoPendente = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        anexador = Anexador(this)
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
            override fun onPageFinished(view: WebView, url: String) { paginaPronta = true; entregarPendentes() }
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
        val auto = intent.getBooleanExtra(EXTRA_AUTO, false)
        web.loadUrl("https://appassets.androidplatform.net/assets/aovivo/index.html" + if (auto) "?auto=1" else "")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        entregarPendentes()
    }

    /** Entrega à página o que veio pelo Compartilhar (ela manda na hora se a conversa estiver aberta, senão guarda até o Começar). */
    private fun entregarPendentes() {
        if (!paginaPronta) return
        val novos = synchronized(pendentes) { pendentes.toList().also { pendentes.clear() } }
        if (novos.isEmpty()) return
        Thread { val r = paraPagina(novos, emptyList()); js("window.lvAnexos && window.lvAnexos($r)") }.start()
    }

    /** {itens:[{id,nome,mime,tipo,previa}], erros:[…]}: o que a página precisa para mostrar; o arquivo fica aqui. */
    private fun paraPagina(novos: List<Anexo>, erros: List<String>): JSONObject {
        val itens = org.json.JSONArray()
        novos.forEach { a ->
            anexos[a.id] = a
            itens.put(JSONObject().put("id", a.id).put("nome", a.nome).put("mime", a.mime).put("icone", a.icone)
                .put("tipo", if (a.texto != null) "texto" else if (a.imagem) "imagem" else "arquivo").put("previa", Anexos.dataUrlPequena(a) ?: ""))
        }
        return JSONObject().put("itens", itens).put("erros", org.json.JSONArray(erros))
    }

    private fun doJson(d: JSONObject): List<Anexo> { val l = d.optJSONArray("anexos") ?: return emptyList(); return (0 until l.length()).mapNotNull { anexos[l.optString(it)] } }

    /** navegarPara: abre o Google Maps em navegação (senão, a busca do lugar em qualquer app de mapa). */
    private fun abrirRota(destino: String): Boolean = try {
        val nav = Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=" + Uri.encode(destino))).setPackage("com.google.android.apps.maps")
        if (nav.resolveActivity(packageManager) != null) startActivity(nav)
        else startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + Uri.encode(destino))))
        true
    } catch (_: Exception) { false }

    /**
     * Ponte HTTP para as chamadas do SDK ao Gemini (o WebView barra por CORS). Só https://generativelanguage.googleapis.com/.
     * O POST ":webrtc" (abrir o canal de voz) vai pelo servidor do Jarvis, que usa a chave paga: com o token temporário o
     * Google devolve 502 (medido em 18/12; ver Live.webrtc). As demais chamadas seguem direto com o token.
     */
    private fun http(json: String): String {
        return try {
            val o = JSONObject(json)
            val url = java.net.URL(o.getString("url"))
            if (url.protocol != "https" || url.host != "generativelanguage.googleapis.com") return JSONObject().put("erro", "endereço não permitido").toString()
            val metodo = o.optString("metodo", "GET").uppercase()
            if (metodo !in setOf("GET", "POST", "DELETE", "PATCH")) return JSONObject().put("erro", "método não permitido").toString()
            val corpo = if (o.isNull("corpo")) null else o.optString("corpo")
            if (metodo == "POST" && url.path.endsWith(":webrtc")) {
                val id = url.path.substringAfterLast("/").substringBefore(":webrtc")
                val oferta = try { JSONObject(corpo ?: "{}").optString("offer_sdp") } catch (_: Exception) { "" }
                var r: JSONObject? = null
                for (i in 0 until 2) { r = Api.post(applicationContext, JSONObject().put("action", "android_live").put("op", "webrtc").put("interactionId", id).put("oferta", oferta), leituraMs = 45000); if (r != null) break }
                val st = r?.optInt("status", 0)?.takeIf { it > 0 } ?: if (r?.optBoolean("ok") == true) 200 else 502
                if (st != 200) Config.evento(applicationContext, "ao vivo: canal de voz falhou (${r?.optString("erro")?.ifBlank { null } ?: "HTTP $st"})")
                return JSONObject().put("status", st).put("cabecalhos", JSONObject().put("content-type", "application/json"))
                    .put("corpo", r?.optString("corpo")?.ifBlank { null } ?: JSONObject().put("error", JSONObject().put("message", r?.optString("erro") ?: "sem resposta do Jarvis")).toString()).toString()
            }
            val c = url.openConnection() as java.net.HttpURLConnection
            c.requestMethod = if (metodo == "PATCH") "POST" else metodo
            if (metodo == "PATCH") c.setRequestProperty("X-HTTP-Method-Override", "PATCH")
            c.connectTimeout = 15000; c.readTimeout = 30000
            o.optJSONObject("cabecalhos")?.let { h -> h.keys().forEach { k -> if (!k.equals("host", true) && !k.equals("content-length", true)) c.setRequestProperty(k, h.getString(k)) } }
            if (corpo != null && metodo != "GET") { c.doOutput = true; c.outputStream.use { it.write(corpo.toByteArray(Charsets.UTF_8)) } }
            val st = c.responseCode
            val txt = (if (st in 200..399) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            val cab = JSONObject()
            c.headerFields.forEach { (k, v) -> if (k != null && v != null && v.isNotEmpty()) cab.put(k.lowercase(), v.joinToString(", ")) }
            c.disconnect()
            if (st >= 400) Config.evento(applicationContext, "ao vivo: Gemini HTTP $st $metodo …${url.path.takeLast(12)}")
            JSONObject().put("status", st).put("cabecalhos", cab).put("corpo", txt).toString()
        } catch (e: Exception) {
            JSONObject().put("erro", e.javaClass.simpleName + ": " + (e.message ?: "")).toString()
        }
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
        try { reconhecedor?.destroy() } catch (_: Exception) {}
        falarId = null; pararEcoAudio()
        try { tts?.stop(); tts?.shutdown() } catch (_: Exception) {}
        try { web.evaluateJavascript("window.lvSair && window.lvSair()", null) } catch (_: Exception) {}
        web.destroy()
        super.onDestroy()
    }

    private fun responderJs(id: String, resp: JSONObject) {
        runOnUiThread { if (!isDestroyed) web.evaluateJavascript("window.__nativo(${JSONObject.quote(id)}, ${JSONObject.quote(resp.toString())})", null) }
    }
    private fun js(codigo: String) { runOnUiThread { if (!isDestroyed) web.evaluateJavascript(codigo, null) } }

    /** Uma frase pelo reconhecedor do Android. Parciais e volume vão para a página (lvParcial, lvNivel); o fim responde a op. */
    private fun ecoOuvir(id: String) {
        pararOuvir(null)
        if (!tem(Manifest.permission.RECORD_AUDIO)) { pedirPermissoes.launch(arrayOf(Manifest.permission.RECORD_AUDIO)); responderJs(id, JSONObject().put("erro", "o microfone não foi liberado para o app")); return }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { responderJs(id, JSONObject().put("erro", "o celular não tem serviço de reconhecimento de voz")); return }
        ouvirId = id
        val r = SpeechRecognizer.createSpeechRecognizer(this)
        reconhecedor = r
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) { js("window.lvNivel && window.lvNivel(${((rmsdB + 2f) / 12f).coerceIn(0f, 1f)})") }
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onPartialResults(b: Bundle?) {
                val t = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: return
                js("window.lvParcial && window.lvParcial(${JSONObject.quote(t)})")
            }
            override fun onResults(b: Bundle?) {
                val t = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
                terminarOuvir(JSONObject().put("texto", t))
            }
            override fun onError(error: Int) {
                val nada = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT
                terminarOuvir(if (nada) JSONObject().put("texto", "").put("nada", true) else JSONObject().put("erro", "reconhecimento falhou (código $error)"))
            }
            override fun onEvent(eventType: Int, params: Bundle?) {}
        })
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
        try { r.startListening(i) } catch (e: Exception) { terminarOuvir(JSONObject().put("erro", "não consegui ligar o microfone")) }
    }

    private fun terminarOuvir(resp: JSONObject) {
        val id = ouvirId ?: return
        ouvirId = null
        try { reconhecedor?.destroy() } catch (_: Exception) {}
        reconhecedor = null
        responderJs(id, resp)
    }

    private fun pararOuvir(id: String?) {
        terminarOuvir(JSONObject().put("texto", "").put("parado", true))
        id?.let { responderJs(it, JSONObject().put("ok", true)) }
    }

    /** Fala pela voz do celular (a mesma do app) e só responde quando a fala acaba ou é interrompida. */
    private fun ecoFalar(id: String, texto: String) {
        calar(null)
        falarId = id
        if (ecoPrivada) { ecoFalarNoCelular(id, texto); return }
        Thread {
            val arq = Conversa.audioDoJarvis(applicationContext, texto)
            runOnUiThread {
                if (falarId != id) { arq?.delete(); return@runOnUiThread }      // interrompida enquanto o áudio vinha
                if (arq == null || !ecoTocar(id, arq)) { arq?.delete(); ecoFalarNoCelular(id, texto) }
                else if (UltimaFala.texto(this) == texto.take(1500)) UltimaFala.registrar(this, texto, arq)
            }
        }.start()
    }

    private var ecoAudio: android.media.MediaPlayer? = null
    @Volatile private var ecoPrivada = false      // última resposta com conteúdo do WhatsApp: só a voz do celular

    private fun ecoTocar(id: String, arq: java.io.File): Boolean {
        val mp = android.media.MediaPlayer()
        return try {
            mp.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            mp.setDataSource(arq.absolutePath)
            mp.setOnCompletionListener { pararEcoAudio(); arq.delete(); fimFala(id, JSONObject().put("ok", true)) }
            mp.setOnErrorListener { _, _, _ -> pararEcoAudio(); arq.delete(); fimFala(id, JSONObject().put("erro", "erro ao tocar a voz")); true }
            mp.prepare(); ecoAudio = mp; mp.start(); true
        } catch (e: Exception) { ecoAudio = null; try { mp.release() } catch (_: Exception) {}; false }
    }

    private fun pararEcoAudio() { val m = ecoAudio; ecoAudio = null; try { m?.release() } catch (_: Exception) {} }

    private fun ecoFalarNoCelular(id: String, texto: String) {
        val falar = {
            val t = tts!!
            t.speak(texto.take(3500), TextToSpeech.QUEUE_FLUSH, null, id)
        }
        if (tts != null && ttsPronto) { falar(); return }
        tts = TextToSpeech(this) { status ->
            runOnUiThread {
                if (status != TextToSpeech.SUCCESS) { val f = falarId; falarId = null; if (f != null) responderJs(f, JSONObject().put("erro", "a voz do celular não iniciou")); return@runOnUiThread }
                val t = tts ?: return@runOnUiThread
                ttsPronto = true
                t.language = Locale("pt", "BR")
                ajustarVozCelular(this, t)
                t.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(u: String?) {}
                    override fun onDone(u: String?) { fimFala(u, JSONObject().put("ok", true)) }
                    override fun onStop(u: String?, interrupted: Boolean) { fimFala(u, JSONObject().put("ok", true).put("interrompido", true)) }
                    @Deprecated("API antiga") override fun onError(u: String?) { fimFala(u, JSONObject().put("erro", "erro na voz do celular")) }
                })
                if (falarId == id) falar()
            }
        }
    }

    private fun fimFala(u: String?, resp: JSONObject) {
        runOnUiThread {
            val f = falarId ?: return@runOnUiThread
            if (u != null && u != f) return@runOnUiThread
            falarId = null
            responderJs(f, resp)
        }
    }

    private fun calar(id: String?) {
        val f = falarId
        falarId = null
        try { tts?.stop() } catch (_: Exception) {}
        pararEcoAudio()
        if (f != null) responderJs(f, JSONObject().put("ok", true).put("interrompido", true))
        id?.let { responderJs(it, JSONObject().put("ok", true)) }
    }

    inner class Ponte {
        /** op: iniciar | ferramenta | fim. Roda fora da thread de UI e responde chamando window.__nativo(id, json). */
        @JavascriptInterface
        fun pedir(id: String, op: String, json: String) {
            if (op == "navegar") {
                val destino = try { JSONObject(json).optString("destino") } catch (_: Exception) { "" }.take(300)
                runOnUiThread {
                    val ok = destino.isNotBlank() && abrirRota(destino)
                    Config.evento(applicationContext, "ao vivo: rota " + if (ok) "aberta" else "falhou")
                    val resp = JSONObject().put("ok", ok).apply { if (!ok) put("erro", "não consegui abrir o mapa") }.toString()
                    if (!isDestroyed) web.evaluateJavascript("window.__nativo(${JSONObject.quote(id)}, ${JSONObject.quote(resp)})", null)
                }
                return
            }
            if (op == "http") { Thread { val resp = http(json); runOnUiThread { if (!isDestroyed) web.evaluateJavascript("window.__nativo(${JSONObject.quote(id)}, ${JSONObject.quote(resp)})", null) } }.start(); return }
            val dados = try { JSONObject(json) } catch (_: Exception) { JSONObject() }
            when (op) {
                "eco_ouvir" -> { runOnUiThread { ecoOuvir(id) }; return }
                "eco_parar" -> { runOnUiThread { pararOuvir(id) }; return }
                "eco_falar" -> { val t = dados.optString("texto"); runOnUiThread { ecoFalar(id, t) }; return }
                "eco_calar" -> { runOnUiThread { calar(id) }; return }
                "local" -> {
                    // Ferramenta localizacaoAtual do Live (20/12): GPS + geocodificador do Android, sem passar pelo servidor.
                    Thread {
                        val l = Localizacao.atual(applicationContext)
                        val resp = if (l == null) JSONObject().put("ok", false).put("erro", if (Localizacao.permitida(applicationContext)) "o GPS não respondeu" else "o app não tem permissão de localização")
                        else JSONObject().put("ok", true).put("lat", l.latitude).put("lon", l.longitude).put("precisao", l.accuracy.toInt()).put("endereco", Localizacao.endereco(applicationContext, l))
                        Config.evento(applicationContext, "ao vivo: posição " + if (l != null) "lida (±${l.accuracy.toInt()} m)" else "indisponível")
                        responderJs(id, resp)
                    }.start()
                    return
                }
                "anexar" -> {
                    val tipo = dados.optString("tipo")
                    runOnUiThread { anexador.escolher(tipo) { novos, erros -> Thread { responderJs(id, paraPagina(novos, erros)) }.start() } }
                    return
                }
                "anexo_tirar" -> { doJson(dados).forEach { anexos.remove(it.id); Anexos.descartar(it) }; responderJs(id, JSONObject().put("ok", true)); return }
                "anexo_conteudo" -> {
                    // Live premium: a imagem vai como quadro de vídeo; texto vai direto; PDF, áudio e vídeo o Jarvis lê antes (só leitura) e viram texto.
                    Thread {
                        val a = doJson(dados).firstOrNull()
                        val resp = JSONObject()
                        when {
                            a == null -> resp.put("erro", "o anexo não está mais disponível")
                            a.texto != null -> resp.put("texto", a.texto.take(12000))
                            a.imagem -> resp.put("dataUrl", "data:image/jpeg;base64," + Anexos.base64(a))
                            else -> { val r = Conversa.perguntarR(applicationContext, "", System.currentTimeMillis().toString(), economico = true, anexos = listOf(a), soLer = true); if (r.real) resp.put("texto", r.texto) else resp.put("erro", r.texto) }
                        }
                        Config.evento(applicationContext, "ao vivo: anexo ${a?.mime ?: "?"} " + if (resp.has("erro")) "falhou" else "entregue")
                        responderJs(id, resp)
                    }.start()
                    return
                }
                "eco_perguntar" -> {
                    val frase = dados.optString("texto").trim().take(4000)
                    val junto = doJson(dados)
                    Thread {
                        val rid = System.currentTimeMillis().toString()
                        val r = Conversa.perguntarR(applicationContext, frase, rid, economico = true, anexos = junto)
                        if (dados.optBoolean("historico", true)) { Historico.add(applicationContext, true, frase, junto); Historico.add(applicationContext, false, r.texto, vozDoJarvis = r.real && !r.privada && junto.isEmpty()) }
                        ecoPrivada = r.privada || !r.real || junto.any { !it.mime.startsWith("image/") }      // áudio e conversa exportada costumam vir do WhatsApp
                        if (r.real) junto.forEach { anexos.remove(it.id) }.also { Anexos.soltar(junto) }
                        if (r.real) UltimaFala.registrar(applicationContext, r.texto, null)
                        Config.evento(applicationContext, "ao vivo (econômico): " + (if (junto.isEmpty()) "" else "${junto.size} anexo(s) · ") + if (r.real) "resposta de ${r.texto.length} caracteres" else "falhou")
                        responderJs(id, JSONObject().put("texto", r.texto).put("real", r.real))
                    }.start()
                    return
                }
            }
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
