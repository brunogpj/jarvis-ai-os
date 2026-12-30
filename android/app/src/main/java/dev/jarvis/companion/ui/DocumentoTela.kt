package dev.jarvis.companion.ui

import android.Manifest
import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PersistableBundle
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.unit.dp
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import dev.jarvis.companion.Anexos
import dev.jarvis.companion.Api
import dev.jarvis.companion.Codigos
import dev.jarvis.companion.Config
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.time.LocalDate
import java.time.format.DateTimeFormatter

/** Lê nota, conhecimento, boleto e comprovante (0.25). O código e o texto são lidos no celular; só o TEXTO do comprovante vai ao Jarvis, para achar quem pagou a quem. */
@Composable
fun DocumentoTela(estado: EstadoApp) {
    val ctx = LocalContext.current
    val escopo = rememberCoroutineScope()
    val toque = LocalHapticFeedback.current
    var lido by remember { mutableStateOf<Codigos.Lido?>(null) }
    var comprovante by remember { mutableStateOf<JSONObject?>(null) }
    var aviso by remember { mutableStateOf<String?>(null) }
    var ocupado by remember { mutableStateOf<String?>(null) }
    var fotoUri by rememberSaveable { mutableStateOf<String?>(null) }

    fun limpar() { lido = null; comprovante = null; aviso = null }
    fun mostrar(l: Codigos.Lido) { limpar(); lido = l; toque.performHapticFeedback(HapticFeedbackType.LongPress); Config.evento(ctx, "documento: lido ${l.javaClass.simpleName}" + if (l is Codigos.Outro) " · ${l.texto.length} caracteres, ${l.texto.count { it.isDigit() }} dígitos" else "") }
    fun falhou(t: String) { ocupado = null; aviso = t }

    fun lerComprovante(texto: String) {
        ocupado = "Entendendo o comprovante…"
        escopo.launch(Dispatchers.IO) {
            val r = Api.post(ctx.applicationContext, JSONObject().put("action", "android_documento").put("op", "ler").put("texto", texto.take(6000)), 45000)
            withContext(Dispatchers.Main) { ocupado = null; if (r == null) aviso = "Não consegui falar com o Jarvis agora. Tente de novo." else if (!r.optBoolean("ok")) aviso = r.optString("mensagem").ifBlank { "Não entendi esse comprovante." } else comprovante = r }
        }
    }
    /** Foto ou print: primeiro procura um código; sem código, lê o texto. */
    fun lerImagem(u: Uri) {
        limpar(); ocupado = "Lendo a imagem…"
        val img = try { InputImage.fromFilePath(ctx, u) } catch (e: Exception) { falhou("Não consegui abrir essa imagem."); return }
        fun texto() = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).process(img)
            .addOnSuccessListener { t ->
                val c = Codigos.noTexto(t.text)
                if (c != null) { ocupado = null; mostrar(c) } else if (t.text.length < 12) falhou("Não achei texto nem código nessa imagem.") else lerComprovante(t.text)
            }
            .addOnFailureListener { falhou("O leitor de texto do Google ainda está sendo baixado. Tente de novo em um minuto."); Config.evento(ctx, "documento: OCR falhou (${it.javaClass.simpleName})") }
        BarcodeScanning.getClient(BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_CODE_128, Barcode.FORMAT_ITF, Barcode.FORMAT_QR_CODE).build()).process(img)
            .addOnSuccessListener { l -> val c = l.mapNotNull { it.rawValue }.map { Codigos.ler(it) }.firstOrNull { it is Codigos.Fiscal || it is Codigos.Boleto || it is Codigos.Pix }; if (c != null) { ocupado = null; mostrar(c) } else texto() }
            .addOnFailureListener { texto() }
    }

    val galeria = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { u -> if (u != null) lerImagem(u) }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> if (ok) fotoUri?.let { lerImagem(Uri.parse(it)) } }
    fun fotografar() { val u = Anexos.novaFoto(ctx); fotoUri = u.toString(); try { camera.launch(u) } catch (e: Exception) { falhou("Não consegui abrir a câmera.") } }
    val permissao = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> if (ok) fotografar() else falhou("A câmera não foi liberada para o app.") }
    fun lerCodigo() {
        limpar()
        val o = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_CODE_128, Barcode.FORMAT_ITF, Barcode.FORMAT_QR_CODE, Barcode.FORMAT_EAN_13).enableAutoZoom().build()
        GmsBarcodeScanning.getClient(ctx, o).startScan()
            .addOnSuccessListener { b -> b.rawValue?.let { mostrar(Codigos.ler(it)) } }
            .addOnFailureListener { falhou("O leitor de códigos do Google ainda está sendo baixado. Tente de novo em um minuto."); Config.evento(ctx, "documento: leitor falhou (${it.javaClass.simpleName}: ${it.message?.take(60)})") }
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
        Text("Ler documento", style = MaterialTheme.typography.headlineMedium, color = Paleta.Texto)
        Text("NF-e, CT-e, MDF-e e boleto pelo código. Comprovante de Pix pela foto ou pelo print.", style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto2, modifier = Modifier.padding(top = 4.dp, bottom = 16.dp))
        Pilula("Ler código de barras ou QR", onClick = { lerCodigo() }, destaque = true)
        Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            BotaoFino("Fotografar") { if (ctx.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) fotografar() else permissao.launch(Manifest.permission.CAMERA) }
            BotaoFino("Escolher print") { galeria.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
        }
        ocupado?.let { Row(Modifier.padding(top = 24.dp), verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(Modifier.size(18.dp), color = Paleta.Destaque, strokeWidth = 2.dp); Text(it, style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto2, modifier = Modifier.padding(start = 12.dp)) } }
        aviso?.let { Text(it, style = MaterialTheme.typography.bodyLarge, color = Paleta.Atencao, modifier = Modifier.padding(top = 24.dp)) }
        lido?.let { Resultado(it, escopo) }
        comprovante?.let { CartaoComprovante(it, escopo) }
        Spacer(Modifier.height(36.dp))
    }
}

fun copiar(ctx: Context, rotulo: String, texto: String, sensivel: Boolean = false) {
    val c = ClipData.newPlainText(rotulo, texto)
    if (sensivel && Build.VERSION.SDK_INT >= 33) c.description.extras = PersistableBundle().apply { putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true) }
    ctx.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(c)
    if (Build.VERSION.SDK_INT < 33) Toast.makeText(ctx, "Copiado.", Toast.LENGTH_SHORT).show()
}
fun abrirLink(ctx: Context, url: String) { try { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Exception) { Toast.makeText(ctx, "Nenhum aplicativo abre esse endereço.", Toast.LENGTH_LONG).show() } }
private fun compartilhar(ctx: Context, t: String) = ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t), "Enviar para"))

@Composable
private fun Folha(conteudo: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxWidth().padding(top = 24.dp).clip(RoundedCornerShape(20.dp)).background(Paleta.Cartao).padding(18.dp), content = conteudo)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Botoes(conteudo: @Composable () -> Unit) = FlowRow(Modifier.padding(top = 14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { conteudo() }

@Composable
private fun Resultado(l: Codigos.Lido, escopo: CoroutineScope) {
    val ctx = LocalContext.current
    Folha {
        when (l) {
            is Codigos.Fiscal -> {
                Text("${l.tipo} nº ${l.numero}", style = MaterialTheme.typography.headlineSmall, color = Paleta.Texto)
                Text("Série ${l.serie}, ${l.uf}, emitida em ${l.mesAno}", style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto2)
                LinhaInfo("CNPJ do emitente", Codigos.cnpj(l.cnpj))
                Text(l.chave.chunked(4).joinToString(" "), style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto, modifier = Modifier.padding(top = 6.dp))
                val portal = l.link ?: when (l.tipo) {
                    "NF-e" -> "https://www.nfe.fazenda.gov.br/portal/consultaRecaptcha.aspx?tipoConsulta=resumo&tipoConteudo=7PhJ+gAVw2g="
                    "CT-e", "CT-e OS" -> "https://www.cte.fazenda.gov.br/portal/consultaRecaptcha.aspx?tipoConsulta=resumo&tipoConteudo=cktLvUUKqh0="
                    "MDF-e" -> "https://dfe-portal.svrs.rs.gov.br/Mdfe/Consulta"
                    else -> null
                }
                Botoes {
                    Pilula("Copiar chave", onClick = { copiar(ctx, "Chave", l.chave) }, destaque = true)
                    if (portal != null) BotaoFino("Consultar") { copiar(ctx, "Chave", l.chave); abrirLink(ctx, portal) }
                    BotaoFino("Enviar") { compartilhar(ctx, "${l.tipo} ${l.numero}, série ${l.serie}\n${l.chave}") }
                }
                if (portal != null && l.link == null) Text("Consultar copia a chave e abre o portal: é só colar.", style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario, modifier = Modifier.padding(top = 10.dp))
            }
            is Codigos.Boleto -> {
                val br = DateTimeFormatter.ofPattern("dd/MM/yyyy")
                Text(l.valor?.let { brl(it) } ?: "Valor não informado", style = MaterialTheme.typography.headlineSmall, color = Paleta.Texto)
                Text(if (l.arrecadacao) "Conta de consumo ou tributo" else l.vence?.let { "Boleto, vence em " + it.format(br) } ?: "Boleto sem data de vencimento",
                    style = MaterialTheme.typography.bodyMedium, color = if (l.vence?.isBefore(LocalDate.now()) == true) Paleta.Erro else Paleta.Texto2)
                Text(l.linha, style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto, modifier = Modifier.padding(top = 10.dp))
                var resp by remember(l) { mutableStateOf<String?>(null) }
                Botoes {
                    Pilula("Copiar código", onClick = { copiar(ctx, "Código do boleto", l.linha.filter { it.isDigit() }) }, destaque = true)
                    if (l.vence != null && !l.vence.isBefore(LocalDate.now()) && resp == null) BotaoFino("Lembrar no vencimento") {
                        resp = "Criando a tarefa…"
                        escopo.launch(Dispatchers.IO) {
                            val r = Api.post(ctx.applicationContext, JSONObject().put("action", "android_acao").put("acao", JSONObject().put("tipo", "tarefa").put("titulo", "Pagar boleto" + (l.valor?.let { " de " + brl(it) } ?: "")).put("data", l.vence.toString()).put("detalhe", l.linha)))
                            withContext(Dispatchers.Main) { resp = r?.optString("mensagem")?.ifBlank { null } ?: "Não consegui criar a tarefa agora." }
                        }
                    }
                }
                resp?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto2, modifier = Modifier.padding(top = 10.dp)) }
                Text("Confira o nome de quem recebe no app do banco antes de pagar.", style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario, modifier = Modifier.padding(top = 10.dp))
            }
            is Codigos.Pix -> {
                Text(l.valor?.let { "Pix de " + brl(it) } ?: "Pix sem valor definido", style = MaterialTheme.typography.headlineSmall, color = Paleta.Texto)
                if (l.nome.isNotBlank()) Text("Para ${l.nome}", style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto2)
                Botoes { Pilula("Copiar o Pix", onClick = { copiar(ctx, "Pix", l.copiaECola) }, destaque = true) }
                Text("O Jarvis não paga nada: cole no app do seu banco.", style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario, modifier = Modifier.padding(top = 10.dp))
            }
            is Codigos.Link -> {
                Text("Endereço de internet", style = MaterialTheme.typography.titleMedium, color = Paleta.Texto)
                Text(l.url, style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto2, modifier = Modifier.padding(top = 4.dp))
                Botoes { BotaoFino("Abrir") { abrirLink(ctx, l.url) }; BotaoFino("Copiar") { copiar(ctx, "Endereço", l.url) } }
            }
            is Codigos.Outro -> {
                val produto = l.texto.length == 13 && l.texto.all { it.isDigit() }
                Text(if (produto) "Código de um produto" else "Código lido", style = MaterialTheme.typography.titleMedium, color = Paleta.Texto)
                Text(l.texto.take(600), style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto2, modifier = Modifier.padding(top = 4.dp))
                Text(if (produto) "É o código da embalagem. O da nota ou do CT-e é o mais comprido, com 44 números, perto de \"Chave de acesso\"." else "Não reconheci como nota, boleto ou Pix.", style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario, modifier = Modifier.padding(top = 6.dp))
                Botoes { BotaoFino("Copiar") { copiar(ctx, "Código", l.texto) } }
            }
        }
    }
}

/** O que o Jarvis entendeu do comprovante. Só o toque num dos botões grava. */
@Composable
private fun CartaoComprovante(c: JSONObject, escopo: CoroutineScope) {
    val ctx = LocalContext.current
    var resp by remember(c) { mutableStateOf<String?>(null) }
    val sentido = c.optString("sentido"); val nome = c.optString("nome"); val aviso = c.optString("aviso")
    var repetido by remember(c) { mutableStateOf(if (aviso.isNotBlank()) sentido else null) }
    var andando by remember(c) { mutableStateOf(false) }
    fun registrar(s: String, confirmado: Boolean = false) {
        if (andando) return
        andando = true; resp = null; repetido = null
        escopo.launch(Dispatchers.IO) {
            val b = JSONObject(c.toString()).put("action", "android_documento").put("op", "registrar").put("sentido", s).put("confirmado", confirmado)
            val r = Api.post(ctx.applicationContext, b, 45000)
            withContext(Dispatchers.Main) {
                andando = false
                // sem resposta não quer dizer que não gravou; a chave é a mesma, então tocar de novo não duplica
                if (r == null) resp = "Não veio a resposta. Pode tocar de novo: o mesmo comprovante não entra duas vezes."
                else if (r.optBoolean("repetido")) { repetido = s; resp = r.optString("mensagem") }
                else resp = (if (r.optBoolean("ok")) "✓ " else "") + r.optString("mensagem")
            }
        }
    }
    Folha {
        Text(brl(c.optDouble("valor")), style = MaterialTheme.typography.headlineMedium, color = Paleta.Texto)
        val d = c.optString("data").split("-")
        Text((if (nome.isBlank()) "" else (if (sentido == "receita") "De $nome, " else "Para $nome, ")) + (if (d.size == 3) "${d[2]}/${d[1]}/${d[0]}" else ""), style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto2)
        Text(when (sentido) { "gasto" -> "Parece um gasto seu, categoria ${c.optString("categoria")}."; "receita" -> "Parece dinheiro que você recebeu."; "proprio" -> "É uma transferência entre contas suas: não é gasto nem receita."; else -> "Não deu para saber se você pagou ou recebeu." },
            style = MaterialTheme.typography.bodyMedium, color = if (sentido == "duvida") Paleta.Atencao else Paleta.Texto2, modifier = Modifier.padding(top = 8.dp))
        if (aviso.isNotBlank() && resp == null) Text("$aviso Pode ser este mesmo.", style = MaterialTheme.typography.bodyMedium, color = Paleta.Atencao, modifier = Modifier.padding(top = 8.dp))
        val feito = resp?.startsWith("✓") == true
        if (!feito) Botoes {
            if (repetido != null) Pilula("Registrar mesmo assim", onClick = { registrar(repetido!!, true) }, destaque = false)
            else if (andando) Text("Registrando…", style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto2, modifier = Modifier.padding(vertical = 10.dp))
            else {
                Pilula("Registrar gasto", onClick = { registrar("gasto") }, destaque = sentido == "gasto")
                Pilula("Registrar receita", onClick = { registrar("receita") }, destaque = sentido == "receita")
            }
        }
        resp?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = if (feito) Paleta.Ok else Paleta.Atencao, modifier = Modifier.padding(top = 12.dp)) }
    }
}
