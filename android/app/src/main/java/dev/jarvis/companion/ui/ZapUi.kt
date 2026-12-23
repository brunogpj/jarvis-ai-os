package dev.jarvis.companion.ui

import androidx.compose.foundation.border
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import dev.jarvis.companion.Anexos
import dev.jarvis.companion.Zap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

@Composable
private fun BotaoLargo(texto: String, ativo: Boolean = true, onClick: () -> Unit) {
    Text(texto, style = MaterialTheme.typography.labelLarge, color = if (ativo) Paleta.Destaque else Paleta.Secundario,
        modifier = Modifier.widthIn(max = 300.dp).fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Paleta.Cartao).border(1.dp, Paleta.Borda, RoundedCornerShape(14.dp))
            .clickable(enabled = ativo, onClick = onClick).heightIn(min = 48.dp).padding(horizontal = 14.dp, vertical = 14.dp))
}

/** Abaixo do resumo da conversa: agenda e tarefas (só com o toque dele) e a resposta sugerida, que abre o WhatsApp com o texto pronto. */
@Composable
fun AcoesDaConversa(c: Zap.Cartao) {
    val ctx = LocalContext.current
    Column(Modifier.padding(top = 6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        c.acoes.forEach { AcaoBotao(it) }
        if (c.resposta.isNotBlank()) {
            Column(Modifier.widthIn(max = 300.dp).fillMaxWidth().clip(RoundedCornerShape(14.dp)).border(1.dp, Paleta.Borda, RoundedCornerShape(14.dp)).padding(horizontal = 14.dp, vertical = 10.dp)) {
                Text("Resposta sugerida", style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario)
                Text(c.resposta, style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto)
            }
            BotaoLargo("↗ Responder no WhatsApp") { if (!Anexos.responderNoWhatsApp(ctx, c.resposta)) android.widget.Toast.makeText(ctx, "Não consegui abrir o WhatsApp.", android.widget.Toast.LENGTH_LONG).show() }
        }
    }
}

@Composable
private fun AcaoBotao(acao: JSONObject) {
    val ctx = LocalContext.current
    val escopo = rememberCoroutineScope()
    val rotulo = acao.optString("rotulo")
    var ocupado by remember(rotulo) { mutableStateOf(false) }
    var feito by remember(rotulo) { mutableStateOf(Zap.feita(ctx, acao)) }
    var aviso by remember(rotulo) { mutableStateOf("") }
    var conflito by remember(rotulo) { mutableStateOf(false) }
    fun fazer(confirmado: Boolean) {
        if (ocupado || feito) return
        ocupado = true; conflito = false; aviso = ""
        val app = ctx.applicationContext
        escopo.launch {
            val r = withContext(Dispatchers.IO) { Zap.executar(app, acao, confirmado) }
            ocupado = false; feito = r.optBoolean("ok"); conflito = r.optBoolean("conflito"); aviso = r.optString("mensagem")
        }
    }
    BotaoLargo(if (ocupado) "Criando…" else if (feito) "✓ " + rotulo.substringAfter(": ") else rotulo, ativo = !ocupado && !feito) { fazer(false) }
    if (aviso.isNotBlank()) Text(aviso, style = MaterialTheme.typography.bodySmall, color = if (conflito) Paleta.Texto else Paleta.Secundario, modifier = Modifier.widthIn(max = 300.dp).padding(horizontal = 6.dp))
    if (conflito) BotaoLargo("Marcar mesmo assim") { fazer(true) }
}

/** Dispositivo → WhatsApp: liga a leitura e escolhe as conversas. */
@Composable
fun CartaoWhatsApp(tick: Int) {
    val ctx = LocalContext.current
    var ligado by remember { mutableStateOf(Zap.ligado(ctx)) }
    var livres by remember { mutableStateOf(Zap.permitidas(ctx)) }
    var voz by remember { mutableStateOf(dev.jarvis.companion.ZapAviso.emVoz(ctx)) }
    var pasta by remember { mutableStateOf(dev.jarvis.companion.ZapAudio.liberada(ctx) != null) }
    val escolher = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.OpenDocumentTree()) { u ->
        if (u != null) { dev.jarvis.companion.ZapAudio.liberar(ctx, u)?.let { android.widget.Toast.makeText(ctx, it, android.widget.Toast.LENGTH_LONG).show() }; pasta = dev.jarvis.companion.ZapAudio.liberada(ctx) != null }
    }
    var todas by remember { mutableStateOf(false) }
    val vistas = remember(tick, ligado, livres) { Zap.vistas(ctx).sortedByDescending { it in livres } }
    val cores = SwitchDefaults.colors(checkedTrackColor = Paleta.Destaque, checkedThumbColor = Paleta.Fundo, uncheckedTrackColor = Paleta.CartaoAlto, uncheckedThumbColor = Paleta.Secundario, uncheckedBorderColor = Paleta.Borda)
    Cartao("WhatsApp", selo = if (!ligado) "Desligado" else if (livres.isEmpty()) "Escolha as conversas" else "${livres.size} liberada" + if (livres.size > 1) "s" else "", seloBom = ligado && livres.isNotEmpty()) {
        Text("Avisa quem mandou mensagem. Só lê, resume e responde (com o seu \"sim\") as conversas que você liberar; o texto fica no celular por 48 horas e vai ao Jarvis quando você pede um resumo. Conversa arquivada ou silenciada não notifica, então não chega aqui.", style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario)
        Row(Modifier.fillMaxWidth().heightIn(min = 52.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Ler notificações", style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto, modifier = Modifier.weight(1f))
            Switch(checked = ligado, onCheckedChange = { ligado = it; Zap.ligar(ctx, it) }, colors = cores)
        }
        if (ligado) {
            Row(Modifier.fillMaxWidth().heightIn(min = 52.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Avisar em voz alta quem mandou", style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto, modifier = Modifier.weight(1f).padding(end = 8.dp))
                Switch(checked = voz, onCheckedChange = { voz = it; dev.jarvis.companion.ZapAviso.emVoz(ctx, it) }, colors = cores)
            }
            Row(Modifier.fillMaxWidth().heightIn(min = 52.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f).padding(end = 8.dp)) {
                    Text("Ouvir os áudios", style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto)
                    Text(if (pasta) "Pasta de mensagens de voz liberada." else "O Android abre a pasta de mensagens de voz: toque em \"Usar esta pasta\".", style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario)
                }
                Switch(checked = pasta, onCheckedChange = { if (it) escolher.launch(dev.jarvis.companion.ZapAudio.inicial()) else { dev.jarvis.companion.ZapAudio.retirar(ctx); pasta = false } }, colors = cores)
            }
            Divisor()
            Text("Conversas que posso ler", style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario, modifier = Modifier.padding(top = 10.dp))
            if (vistas.isEmpty()) Text("As conversas aparecem aqui quando chegar a próxima mensagem de cada uma.", style = MaterialTheme.typography.bodyMedium, color = Paleta.Secundario, modifier = Modifier.padding(vertical = 10.dp))
            vistas.take(if (todas) 60 else 8).forEach { n ->
                Row(Modifier.fillMaxWidth().heightIn(min = 52.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(n, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto, modifier = Modifier.weight(1f).padding(end = 8.dp))
                    Switch(checked = n in livres, onCheckedChange = { Zap.permitir(ctx, n, it); livres = Zap.permitidas(ctx) }, colors = cores)
                }
            }
            if (!todas && vistas.size > 8) Pilula("Ver todas (${vistas.size})", onClick = { todas = true })
            Spacer(Modifier.height(8.dp))
            Text("Diga: \"quem me mandou mensagem?\", \"resume o grupo da família\" ou \"responde à Maria que chego em 10 minutos\".", style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario)
        }
    }
}
