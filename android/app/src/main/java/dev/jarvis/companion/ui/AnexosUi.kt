package dev.jarvis.companion.ui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import dev.jarvis.companion.Anexo
import dev.jarvis.companion.Anexos
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

/** Anexo de uma mensagem já enviada, como está no histórico do aparelho. */
class AnexoMsg(val nome: String, val mime: String, val mini: String) {
    val icone get() = when { mime.startsWith("image/") -> "🖼"; mime.startsWith("video/") -> "🎬"; mime.startsWith("audio/") -> "🎵"; mime == "application/pdf" -> "📕"; else -> "📄" }
}

@Composable
private fun bitmapDe(f: File?): Bitmap? {
    val b by produceState<Bitmap?>(null, f?.path) { value = f?.let { withContext(Dispatchers.IO) { BitmapFactory.decodeFile(it.path) } } }
    return b
}

/** O "+" da caixa de mensagem, com os quatro tipos de anexo. */
@Composable
fun BotaoAnexar(aoEscolher: (String) -> Unit) {
    var aberto by remember { mutableStateOf(false) }
    Box {
        Box(Modifier.size(48.dp).clip(CircleShape).clickable { aberto = true }.semantics { contentDescription = "Adicionar imagem, áudio, vídeo ou arquivo" }, contentAlignment = Alignment.Center) {
            Text("+", style = MaterialTheme.typography.headlineSmall, color = Paleta.Destaque)
        }
        DropdownMenu(expanded = aberto, onDismissRequest = { aberto = false }, containerColor = Paleta.CartaoAlto) {
            listOf("camera" to "📷  Câmera", "midia" to "🖼  Fotos, prints e vídeos", "audio" to "🎵  Áudio", "arquivo" to "📄  Arquivos").forEach { (tipo, nome) ->
                DropdownMenuItem(text = { Text(nome, style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto) }, onClick = { aberto = false; aoEscolher(tipo) })
            }
        }
    }
}

/** O que vai junto na próxima mensagem, com ✕ para tirar. */
@Composable
fun BandejaAnexos(anexos: List<Anexo>, aoTirar: (Anexo) -> Unit) {
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        anexos.forEach { a ->
            Box {
                val b = bitmapDe(a.miniatura)
                Box(Modifier.padding(top = 6.dp, end = 6.dp).clip(RoundedCornerShape(12.dp)).background(Paleta.Cartao).border(1.dp, Paleta.Borda, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) {
                    if (b != null) Image(b.asImageBitmap(), a.nome, contentScale = ContentScale.Crop, modifier = Modifier.size(72.dp))
                    else Text("${a.icone} ${a.nome}", maxLines = 2, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodySmall, color = Paleta.Texto, modifier = Modifier.widthIn(max = 160.dp).heightIn(min = 40.dp).padding(10.dp))
                }
                Box(Modifier.align(Alignment.TopEnd).size(28.dp).clip(CircleShape).background(Paleta.CartaoAlto).border(1.dp, Paleta.Borda, CircleShape).clickable { aoTirar(a) }
                    .semantics { contentDescription = "Tirar ${a.nome}" }, contentAlignment = Alignment.Center) { Text("✕", style = MaterialTheme.typography.labelMedium, color = Paleta.Texto) }
            }
        }
    }
}

/** Anexos dentro do balão: imagem visível (toque amplia), os demais como etiqueta com o nome. */
@Composable
fun AnexosDoBalao(anexos: List<AnexoMsg>) {
    val ctx = LocalContext.current
    var ampliada by remember { mutableStateOf<File?>(null) }
    Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(bottom = 4.dp)) {
        anexos.forEach { a ->
            val f = remember(a.mini) { Anexos.miniatura(ctx, a.mini) }
            val b = bitmapDe(f)
            if (b != null) Box(contentAlignment = Alignment.Center) {
                Image(b.asImageBitmap(), a.nome, contentScale = ContentScale.Fit, modifier = Modifier.widthIn(max = 240.dp).heightIn(max = 300.dp).clip(RoundedCornerShape(16.dp)).border(1.dp, Paleta.Borda, RoundedCornerShape(16.dp)).clickable { ampliada = f })
                if (a.mime.startsWith("video/")) Text("🎬", style = MaterialTheme.typography.headlineSmall)
            } else Text("${a.icone} ${a.nome}", maxLines = 2, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto,
                modifier = Modifier.widthIn(max = 280.dp).clip(RoundedCornerShape(14.dp)).background(Paleta.Cartao).border(1.dp, Paleta.Borda, RoundedCornerShape(14.dp)).padding(horizontal = 12.dp, vertical = 10.dp))
        }
    }
    ampliada?.let { f ->
        Dialog(onDismissRequest = { ampliada = null }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
            Box(Modifier.fillMaxSize().background(Color(0xF2000000)).clickable { ampliada = null }, contentAlignment = Alignment.Center) {
                bitmapDe(f)?.let { Image(it.asImageBitmap(), "Imagem ampliada", contentScale = ContentScale.FillWidth, modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState())) }
            }
        }
    }
}
