package dev.jarvis.companion.ui

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import dev.jarvis.companion.Anexos
import dev.jarvis.companion.Api
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File

/** O pedido em andamento vive fora da tela: sair dela não joga fora uma imagem já paga. */
private object Oficina {
    val escopo = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    var andando by mutableStateOf(false)
    var aviso by mutableStateOf<String?>(null)
    var versao by mutableIntStateOf(0)
    fun arquivo(ctx: Context) = File(File(ctx.cacheDir, "estudio").apply { mkdirs() }, "ultima.jpg")

    fun gerar(ctx: Context, corpo: JSONObject) {
        if (andando) return
        andando = true; aviso = null
        escopo.launch {
            corpo.put("action", "android_imagem").put("op", "gerar").put("rid", System.currentTimeMillis().toString())
            var r: JSONObject? = null
            // O endereço do Apps Script às vezes perde a resposta depois de já ter gerado. Mesmo rid: a imagem volta sem nova cobrança.
            for (t in 0 until 6) { r = Api.post(ctx, JSONObject(corpo.toString()), 150_000); if (r != null && !r.optBoolean("andando")) break; delay(6000) }
            val bmp = r?.optString("base64")?.takeIf { it.length > 100 }?.let { try { val b = Base64.decode(it, Base64.DEFAULT); BitmapFactory.decodeByteArray(b, 0, b.size) } catch (_: Exception) { null } }
            if (bmp != null) arquivo(ctx).outputStream().use { bmp.compress(Bitmap.CompressFormat.JPEG, 94, it) }
            withContext(Dispatchers.Main) {
                andando = false
                if (bmp != null) { versao++; aviso = if (r!!.isNull("custoBRL")) null else "Custou cerca de " + brl(r.optDouble("custoBRL")) + "." }
                else aviso = r?.optString("mensagem")?.ifBlank { null } ?: "A resposta não chegou. Se a imagem foi gerada, ela está na pasta Jarvis Estúdio do seu Drive."
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun EstudioTela() {
    val ctx = LocalContext.current
    val app = ctx.applicationContext
    val escopo = rememberCoroutineScope()
    var pedido by rememberSaveable { mutableStateOf("") }
    var estilo by rememberSaveable { mutableStateOf("Livre") }
    var formato by rememberSaveable { mutableStateOf("1:1") }
    var qualidade by rememberSaveable { mutableStateOf("rapida") }
    var base by remember { mutableStateOf<Bitmap?>(null) }
    var precos by remember { mutableStateOf<JSONObject?>(null) }
    var semPreco by remember { mutableStateOf(false) }
    fun buscarPrecos() { semPreco = false; escopo.launch(Dispatchers.IO) { val r = Api.post(app, JSONObject().put("action", "android_imagem").put("op", "precos")); withContext(Dispatchers.Main) { if (r != null && r.optBoolean("ok")) precos = r else semPreco = true } } }
    LaunchedEffect(Unit) { buscarPrecos() }
    val escolher = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { u ->
        if (u != null) escopo.launch(Dispatchers.IO) {
            val a = Anexos.ler(app, u).todos.firstOrNull()
            val b = a?.arquivo?.let { BitmapFactory.decodeFile(it.path) }
            a?.let { Anexos.descartar(it) }
            withContext(Dispatchers.Main) { base = b; if (b == null) Toast.makeText(ctx, "Não consegui abrir essa foto.", Toast.LENGTH_LONG).show() }
        }
    }
    val preco = precos?.optJSONObject("precos")?.optDouble(qualidade)?.takeIf { !it.isNaN() }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
        Text("Estúdio de imagens", style = MaterialTheme.typography.headlineMedium, color = Paleta.Texto)
        OutlinedTextField(pedido, { if (it.length <= 1200) pedido = it }, Modifier.fillMaxWidth().padding(top = 14.dp), minLines = 3, maxLines = 7, shape = RoundedCornerShape(20.dp),
            label = { Text(if (base == null) "Descreva a imagem" else "O que mudar na foto") },
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Paleta.Destaque, unfocusedBorderColor = Paleta.Borda, cursorColor = Paleta.Destaque, focusedContainerColor = Paleta.Cartao, unfocusedContainerColor = Paleta.Cartao,
                focusedTextColor = Paleta.Texto, unfocusedTextColor = Paleta.Texto, focusedLabelColor = Paleta.Destaque, unfocusedLabelColor = Paleta.Secundario))
        Row(Modifier.padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            base?.let { Image(it.asImageBitmap(), "Foto escolhida", Modifier.size(56.dp).clip(RoundedCornerShape(12.dp)), contentScale = ContentScale.Crop) }
            BotaoFino(if (base == null) "Partir de uma foto" else "Tirar a foto") { if (base != null) base = null else escolher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
        }
        Escolha("Estilo", listOf("Livre", "Foto realista", "Ilustração", "Pixel art", "Logotipo").map { it to it }, estilo) { estilo = it }
        Escolha("Formato", listOf("1:1" to "Quadrado", "9:16" to "Celular", "16:9" to "Tela larga"), formato) { formato = it }
        val ps = precos?.optJSONObject("precos")
        fun nomeQ(k: String, n: String) = n + (ps?.optDouble(k)?.takeIf { !it.isNaN() }?.let { ", " + brl(it) } ?: "")
        Escolha("Qualidade", listOf("rapida" to nomeQ("rapida", "Rápida"), "capricho" to nomeQ("capricho", "Caprichada")), qualidade) { qualidade = it }

        Spacer(Modifier.height(20.dp))
        if (Oficina.andando) Row(verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(Modifier.size(20.dp), color = Paleta.Destaque, strokeWidth = 2.dp); Text("Criando. Leva de 5 a 40 segundos…", style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto2, modifier = Modifier.padding(start = 12.dp)) }
        else if (preco != null) Pilula("Gerar por cerca de " + brl(preco), destaque = pedido.trim().length >= 3, onClick = {
            if (pedido.trim().length < 3) return@Pilula
            val c = JSONObject().put("pedido", pedido.trim() + if (estilo == "Livre") "" else "\nEstilo: $estilo.").put("aspecto", formato).put("qualidade", qualidade)
            base?.let { b -> val k = minOf(1f, 1280f / maxOf(b.width, b.height)); val m = if (k < 1f) Bitmap.createScaledBitmap(b, (b.width * k).toInt(), (b.height * k).toInt(), true) else b
                c.put("base", ByteArrayOutputStream().also { s -> m.compress(Bitmap.CompressFormat.JPEG, 85, s) }.toByteArray().let { Base64.encodeToString(it, Base64.NO_WRAP) }) }
            Oficina.gerar(app, c)
        }) else if (semPreco) BotaoFino("Não consegui ver o preço. Tentar de novo") { buscarPrecos() }
        else Text("Consultando o preço…", style = MaterialTheme.typography.bodyMedium, color = Paleta.Secundario)
        precos?.let { Text("No mês: " + brl(it.optDouble("gastoBRL")) + " de " + brl(it.optDouble("tetoBRL")) + " em IA.", style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario, modifier = Modifier.padding(top = 10.dp)) }
        Oficina.aviso?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto2, modifier = Modifier.padding(top = 12.dp)) }

        val v = Oficina.versao
        val img by produceState<Bitmap?>(null, v) { value = withContext(Dispatchers.IO) { Oficina.arquivo(app).takeIf { it.exists() }?.let { BitmapFactory.decodeFile(it.path) } } }
        img?.let { b ->
            Image(b.asImageBitmap(), "Última imagem criada", Modifier.fillMaxWidth().padding(top = 18.dp).clip(RoundedCornerShape(18.dp)), contentScale = ContentScale.FillWidth)
            FlowRow(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                BotaoFino("Salvar na galeria") { Toast.makeText(ctx, if (salvarNaGaleria(app, Oficina.arquivo(app))) "Salva em Imagens, pasta Jarvis." else "Não consegui salvar.", Toast.LENGTH_LONG).show() }
                BotaoFino("Compartilhar") {
                    val u = FileProvider.getUriForFile(ctx, Anexos.AUTORIDADE, Oficina.arquivo(app))
                    ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "Enviar para"))
                }
                BotaoFino("Editar esta") { base = b; pedido = "" }
            }
        }
        Spacer(Modifier.height(36.dp))
    }
}

private fun salvarNaGaleria(ctx: Context, f: File): Boolean = try {
    val v = ContentValues().apply {
        put(MediaStore.Images.Media.DISPLAY_NAME, "jarvis-${System.currentTimeMillis()}.jpg"); put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
        if (Build.VERSION.SDK_INT >= 29) put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Jarvis")
    }
    val u = ctx.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v)!!
    ctx.contentResolver.openOutputStream(u)!!.use { s -> f.inputStream().use { it.copyTo(s) } }; true
} catch (_: Exception) { false }

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Escolha(titulo: String, opcoes: List<Pair<String, String>>, atual: String, aoEscolher: (String) -> Unit) {
    Text(titulo, style = MaterialTheme.typography.bodyMedium, color = Paleta.Secundario, modifier = Modifier.padding(top = 18.dp, bottom = 8.dp))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { opcoes.forEach { (k, n) -> Opcao(n, k == atual) { aoEscolher(k) } } }
}
