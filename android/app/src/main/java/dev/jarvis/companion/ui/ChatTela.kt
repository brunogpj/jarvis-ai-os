package dev.jarvis.companion.ui

import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.size
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import dev.jarvis.companion.Anexos
import dev.jarvis.companion.Cofre
import dev.jarvis.companion.Config
import dev.jarvis.companion.ConversaActivity
import dev.jarvis.companion.Conversa
import dev.jarvis.companion.FalaService
import dev.jarvis.companion.Historico
import dev.jarvis.companion.UltimaFala
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class Msg(val voce: Boolean, val texto: String, val em: Long, val anexos: List<AnexoMsg> = emptyList(), val jarvis: Boolean = false) { val chave: String get() = "$em|$voce" }

private fun lerMsgs(ctx: Context): List<Msg> {
    val h = Historico.ler(ctx)
    return (0 until h.length()).map { val o = h.getJSONObject(it); val a = o.optJSONArray("a")
        Msg(o.optBoolean("v"), o.optString("t"), o.optLong("em"), if (a == null) emptyList() else (0 until a.length()).map { i -> a.getJSONObject(i).let { x -> AnexoMsg(x.optString("n"), x.optString("m"), x.optString("f")) } }, o.optBoolean("j")) }
}

/** As três frases das pílulas (segurar para trocar). */
object Atalhos {
    val padrao = listOf("Que horas são", "Quanto tenho livre", "O que vence hoje")
    fun ler(ctx: Context): List<String> = try {
        val j = JSONArray(Config.estado(ctx).getString("atalhos", "") ?: "")
        (0 until 3).map { j.optString(it, "").ifBlank { padrao[it] } }
    } catch (e: Exception) { padrao }
    fun salvar(ctx: Context, indice: Int, frase: String) {
        val j = JSONArray(); ler(ctx).forEachIndexed { i, f -> j.put(if (i == indice) frase.trim() else f) }
        Config.estado(ctx).edit().putString("atalhos", j.toString()).apply()
    }
}

/** Pergunta direta (as pílulas): o mesmo caminho do botão de voz, mas sem a tela de reconhecimento. A resposta sai falada. */
private fun perguntarFalando(ctx: Context, frase: String) {
    val rid = System.currentTimeMillis().toString()
    Config.evento(ctx, "conversa: pedido de ${frase.length} caracteres")
    Config.estado(ctx).edit().putString("ultima_pergunta", frase).putString("ultima_resposta", "(aguardando…)").apply()
    Historico.add(ctx, true, frase)
    ContextCompat.startForegroundService(ctx, Intent(ctx, FalaService::class.java).putExtra("id", "c$rid").putExtra("pergunta", frase).putExtra("rid", rid))
}

@Composable
fun ChatTela(estado: EstadoApp, modifier: Modifier = Modifier) {
    val ctx = LocalContext.current
    val escopo = rememberCoroutineScope()
    var msgs by remember { mutableStateOf(lerMsgs(ctx)) }
    var vista by remember { mutableStateOf(Historico.assinatura(ctx)) }
    var aguardando by remember { mutableStateOf(false) }
    var texto by rememberSaveable { mutableStateOf("") }
    var atalhos by remember { mutableStateOf(Atalhos.ler(ctx)) }
    var editando by remember { mutableStateOf(-1) }
    var selecionando by remember { mutableStateOf(false) }
    var marcadas by remember { mutableStateOf(setOf<String>()) }
    var confirmaTudo by remember { mutableStateOf(false) }
    val lista = rememberLazyListState()
    var minuto by remember { mutableStateOf(System.currentTimeMillis() / 60_000) }   // resposta com valores se tapa sozinha depois de uns minutos
    var noFim by remember { mutableStateOf(false) }
    val anexos = Anexos.doChat
    fun avisar(t: String) = android.widget.Toast.makeText(ctx, t, android.widget.Toast.LENGTH_LONG).show()
    fun anexar(tipo: String) {
        estado.anexador?.escolher(tipo) { novos, erros ->
            erros.firstOrNull()?.let { avisar(it) }
            novos.forEach { a -> val x = Anexos.excede(anexos, a); if (x == null) anexos.add(a) else { Anexos.descartar(a); avisar(x) } }
        }
    }

    fun alternar(chave: String) { marcadas = if (chave in marcadas) marcadas - chave else marcadas + chave }
    fun sairDaSelecao() { selecionando = false; marcadas = emptySet() }
    fun apagar(chaves: Set<String>) { Historico.remover(ctx, chaves); msgs = lerMsgs(ctx); vista = Historico.assinatura(ctx); sairDaSelecao() }

    // mensagens que entram pelo microfone, pelas pílulas ou pelos botões da notificação aparecem sozinhas
    LaunchedEffect(Unit) {
        while (true) {
            val a = Historico.assinatura(ctx)
            if (a != vista) { vista = a; msgs = lerMsgs(ctx) }
            minuto = System.currentTimeMillis() / 60_000
            delay(1000)
        }
    }
    LaunchedEffect(msgs.size, aguardando) {
        val n = msgs.size + (if (aguardando) 1 else 0)
        if (n > 0 && !selecionando) {
            // Abrir a conversa vai direto ao fim: animada, a lista parava no meio quando os balões altos ainda não tinham sido medidos (29/12).
            if (noFim) lista.animateScrollToItem(n - 1, Int.MAX_VALUE / 2) else { lista.scrollToItem(n - 1, Int.MAX_VALUE / 2); noFim = true }
        }
    }

    fun enviarJa() {
        val frase = texto.trim()
        val junto = anexos.toList()
        if ((frase.isEmpty() && junto.isEmpty()) || aguardando) return
        texto = ""; anexos.clear()
        Historico.add(ctx, true, frase, junto); msgs = lerMsgs(ctx); aguardando = true
        Config.evento(ctx, "chat: pedido de ${frase.length} caracteres" + if (junto.isEmpty()) "" else " com ${junto.size} anexo(s): ${junto.joinToString { it.mime }}")
        val app = ctx.applicationContext
        escopo.launch(Dispatchers.IO) {
            val r = Conversa.perguntarR(app, frase, System.currentTimeMillis().toString(), cartoes = true, anexos = junto)
            Historico.add(app, false, r.texto, vozDoJarvis = r.real && !r.privada && junto.isEmpty())
            if (junto.isNotEmpty()) Config.evento(app, if (r.real) "chat: anexo respondido (${r.texto.length} caracteres)" else "chat: anexo falhou")
            withContext(Dispatchers.Main) {
                // Falhou: a mensagem e os anexos voltam para a caixa, para tentar de novo sem escolher tudo outra vez.
                if (junto.isNotEmpty()) { if (r.real) Anexos.soltar(junto) else if (anexos.isEmpty()) { anexos.addAll(junto); if (texto.isBlank()) texto = frase } }
                aguardando = false; msgs = lerMsgs(app) }
        }
    }

    /** Pergunta cuja resposta mostra o dinheiro dele pede a digital antes; o resto segue direto. */
    fun enviar() { if (Cofre.ehConsulta(texto)) Cofre.abrir(ctx, "Responder com os seus valores") { enviarJa() } else enviarJa() }
    LaunchedEffect(estado.pedido, aguardando) { estado.pedido?.let { if (!aguardando) { estado.pedido = null; val rascunho = texto; val guardados = anexos.toList(); anexos.clear(); texto = it; enviarJa(); texto = rascunho; anexos.addAll(guardados) } } }

    Column(modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 10.dp, top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Chat", style = MaterialTheme.typography.headlineMedium, color = Paleta.Texto, modifier = Modifier.weight(1f))
            if (!selecionando) {
                if (UltimaFala.existe(ctx)) Box(Modifier.size(48.dp).clip(CircleShape).clickable {
                    if (Cofre.temValor(UltimaFala.texto(ctx))) Cofre.abrir(ctx, "Ouvir uma resposta com valores") { UltimaFala.repetir(ctx) } else UltimaFala.repetir(ctx)
                }, contentAlignment = Alignment.Center) { Icone(Icones.Som, Paleta.Texto2, 22.dp, "Ouvir de novo a última fala") }
                if (msgs.isNotEmpty()) Box(Modifier.size(48.dp).clip(CircleShape).clickable { selecionando = true }, contentAlignment = Alignment.Center) { Icone(Icones.Lixeira, Paleta.Texto2, 22.dp, "Apagar mensagens") }
            }
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            if (msgs.isEmpty() && !aguardando) {
                Column(Modifier.fillMaxSize().padding(32.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                    Orbe(96.dp)
                    Spacer(Modifier.height(18.dp))
                    Text("Como posso ajudar?", style = MaterialTheme.typography.headlineSmall, color = Paleta.Texto)
                    Spacer(Modifier.height(6.dp))
                    Text("Escreva, use um atalho ou toque no orbe da barra para conversar ao vivo. Segure um atalho para trocar a frase.", style = MaterialTheme.typography.bodyMedium,
                        color = Paleta.Secundario, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                }
            } else {
                LazyColumn(state = lista, contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(msgs.size) { i ->
                        val m = msgs[i]
                        val dia = diaDe(m.em)
                        if (m.em > 0 && (i == 0 || dia != diaDe(msgs[i - 1].em))) Text(nomeDoDia(m.em), style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario,
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 10.dp))
                        val tapada = !Cofre.aberto && minuto - m.em / 60_000 >= 3 && Cofre.temValor(m.texto)
                        ItemMsg(tapada, m, selecionando, m.chave in marcadas, { alternar(m.chave) }, { selecionando = true; marcadas = marcadas + m.chave }) { t -> val falar = { UltimaFala.repetir(ctx, dev.jarvis.companion.Zap.falavel(t), m.jarvis) }; if (Cofre.temValor(t)) Cofre.abrir(ctx, "Ouvir uma resposta com valores") { falar() } else falar() }
                    }
                    if (aguardando) item { Digitando() }
                }
            }
        }

        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (selecionando) {
                Pilula("Cancelar", onClick = { sairDaSelecao() })
                Pilula(if (marcadas.isEmpty()) "Marque os balões" else "Apagar (${marcadas.size})", onClick = { if (marcadas.isNotEmpty()) apagar(marcadas) }, destaque = marcadas.isNotEmpty())
                Pilula("Marcar todos", onClick = { marcadas = msgs.map { it.chave }.toSet() })
                Pilula("Apagar tudo", onClick = { confirmaTudo = true })
            } else {
                atalhos.forEachIndexed { i, f -> Pilula(f, onClick = { if (Cofre.ehConsulta(f)) Cofre.abrir(ctx, "Responder com os seus valores") { perguntarFalando(ctx, f) } else perguntarFalando(ctx, f) }, onLongClick = { editando = i }) }
            }
        }

        if (anexos.isNotEmpty()) BandejaAnexos(anexos) { anexos.remove(it); Anexos.descartar(it) }

        Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 10.dp), verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = texto, onValueChange = { texto = it }, modifier = Modifier.weight(1f),
                placeholder = { Text(if (anexos.isEmpty()) "Pergunte ou peça algo" else "Pergunte algo", color = Paleta.Secundario, maxLines = 1) },
                leadingIcon = { BotaoAnexar { anexar(it) } },
                shape = RoundedCornerShape(26.dp), maxLines = 4,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = Paleta.Destaque, unfocusedBorderColor = Paleta.Borda, cursorColor = Paleta.Destaque,
                    focusedContainerColor = Paleta.Cartao, unfocusedContainerColor = Paleta.Cartao,
                    focusedTextColor = Paleta.Texto, unfocusedTextColor = Paleta.Texto
                )
            )
            // 0.20: com texto ou anexo só aparece Enviar; vazio, voz e Ao vivo. Os três botões juntos espremiam a caixa depois do "+".
            if (texto.isNotBlank() || anexos.isNotEmpty()) BotaoRedondo(Icones.Enviar, "Enviar", { enviar() }, preenchido = true)
            else BotaoRedondo(Icones.Microfone, "Fazer uma pergunta por voz", { ctx.startActivity(Intent(ctx, ConversaActivity::class.java)) })
        }
    }

    if (confirmaTudo) {
        AlertDialog(
            onDismissRequest = { confirmaTudo = false },
            containerColor = Paleta.CartaoAlto,
            title = { Text("Apagar todas as conversas?", color = Paleta.Texto) },
            text = { Text("Os ${msgs.size} balões deste aparelho serão apagados. Não dá para desfazer.", color = Paleta.Secundario) },
            confirmButton = { TextButton({ confirmaTudo = false; Historico.limpar(ctx); msgs = lerMsgs(ctx); vista = Historico.assinatura(ctx); sairDaSelecao() }) { Text("Apagar tudo", color = Paleta.Destaque) } },
            dismissButton = { TextButton({ confirmaTudo = false }) { Text("Cancelar", color = Paleta.Secundario) } }
        )
    }

    if (editando >= 0) {
        var novo by remember(editando) { mutableStateOf(atalhos[editando]) }
        AlertDialog(
            onDismissRequest = { editando = -1 },
            containerColor = Paleta.CartaoAlto,
            title = { Text("Frase do atalho", color = Paleta.Texto) },
            text = {
                OutlinedTextField(value = novo, onValueChange = { if (it.length <= 40) novo = it }, singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Paleta.Destaque, unfocusedBorderColor = Paleta.Borda, focusedTextColor = Paleta.Texto, unfocusedTextColor = Paleta.Texto))
            },
            confirmButton = { TextButton({ Atalhos.salvar(ctx, editando, novo); atalhos = Atalhos.ler(ctx); editando = -1 }) { Text("Salvar", color = Paleta.Destaque) } },
            dismissButton = { TextButton({ editando = -1 }) { Text("Cancelar", color = Paleta.Secundario) } }
        )
    }
}

private val hora = SimpleDateFormat("HH:mm", Locale("pt", "BR"))
private fun diaDe(em: Long): String = SimpleDateFormat("yyyyMMdd", Locale.US).format(Date(em))
private fun nomeDoDia(em: Long): String {
    val agora = System.currentTimeMillis()
    return when (diaDe(em)) { diaDe(agora) -> "Hoje"; diaDe(agora - 86_400_000) -> "Ontem"; else -> SimpleDateFormat("EEEE, d 'de' MMMM", Locale("pt", "BR")).format(Date(em)).replaceFirstChar { it.uppercase() } }
}

@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
private fun ItemMsg(tapada: Boolean, m: Msg, selecionando: Boolean, marcada: Boolean, aoAlternar: () -> Unit, aoSegurar: () -> Unit, aoOuvir: (String) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
        if (selecionando) Text(if (marcada) "☑" else "☐", style = MaterialTheme.typography.titleLarge, color = if (marcada) Paleta.Destaque else Paleta.Secundario, modifier = Modifier.padding(end = 8.dp, top = 4.dp))
        Box(Modifier.weight(1f)) {
            Box(Modifier.combinedClickable(onClick = { if (selecionando) aoAlternar() }, onLongClick = aoSegurar)) { Balao(tapada, m, aoOuvir) }
            if (selecionando) Box(Modifier.matchParentSize().clickable { aoAlternar() })
        }
    }
}

@Composable
private fun Balao(tapada: Boolean, m: Msg, aoOuvir: (String) -> Unit) {
    fun ver(t: String) = if (tapada) Cofre.tapar(t) else t
    if (m.voce) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End) {
            if (m.anexos.isNotEmpty()) AnexosDoBalao(m.anexos)
            if (m.texto.isNotBlank()) Box(
                Modifier.widthIn(max = 300.dp).clip(RoundedCornerShape(20.dp, 6.dp, 20.dp, 20.dp)).background(Paleta.BalaoVoce)
                    .padding(horizontal = 14.dp, vertical = 10.dp)
            ) { Text(ver(m.texto), style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto) }
            if (m.em > 0) Text(hora.format(Date(m.em)), style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario, modifier = Modifier.padding(top = 2.dp, end = 4.dp))
        }
    } else if (m.texto.startsWith(dev.jarvis.companion.Midia.PREFIXO)) {
        CartaoMidia(m)
    } else {
        val zap = remember(m.texto) { dev.jarvis.companion.Zap.cartao(m.texto) }
        val ctx = LocalContext.current
        Column(Modifier.fillMaxWidth().padding(top = 6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Orbe(26.dp)
                    Text("Jarvis", style = MaterialTheme.typography.titleSmall, color = Paleta.Texto, modifier = Modifier.padding(start = 8.dp))
                    if (m.em > 0) Text(hora.format(Date(m.em)), style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario, modifier = Modifier.padding(start = 8.dp))
                }
                Text(ver(zap?.texto ?: m.texto), style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto, modifier = Modifier.padding(top = 6.dp))
                if (zap != null) AcoesDaConversa(zap)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (tapada) Text("Mostrar valores", style = MaterialTheme.typography.labelLarge, color = Paleta.Destaque,
                        modifier = Modifier.clip(RoundedCornerShape(12.dp)).clickable { Cofre.abrir(ctx) }.padding(end = 14.dp, top = 14.dp, bottom = 14.dp))
                    Box(Modifier.size(48.dp).clip(CircleShape).clickable { aoOuvir(m.texto) }, contentAlignment = Alignment.CenterStart) { Icone(Icones.Som, Paleta.Secundario, 20.dp, "Ouvir a resposta") }
                    // Jarvis → WhatsApp: qualquer resposta; quem escolhe a conversa e envia é o dono
                    Text("Enviar no WhatsApp", style = MaterialTheme.typography.bodyMedium, color = Paleta.Secundario,
                        modifier = Modifier.clip(RoundedCornerShape(12.dp)).clickable { if (!Anexos.responderNoWhatsApp(ctx, ver(zap?.texto ?: m.texto))) android.widget.Toast.makeText(ctx, "Não consegui abrir o WhatsApp.", android.widget.Toast.LENGTH_LONG).show() }
                            .padding(vertical = 14.dp, horizontal = 4.dp))
                }
                val sugerida = remember(m.texto) { Anexos.respostaSugerida(m.texto) }
                if (sugerida != null) {
                    Text("Responder no WhatsApp", style = MaterialTheme.typography.labelLarge, color = Paleta.Destaque,
                        modifier = Modifier.padding(top = 4.dp).clip(RoundedCornerShape(14.dp)).border(1.dp, Paleta.Borda, RoundedCornerShape(14.dp))
                            .clickable { if (!Anexos.responderNoWhatsApp(ctx, sugerida)) android.widget.Toast.makeText(ctx, "Não consegui abrir o WhatsApp.", android.widget.Toast.LENGTH_LONG).show() }
                            .padding(horizontal = 16.dp, vertical = 14.dp))
                }
        }
    }
}

@Composable
private fun Digitando() {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Orbe(28.dp, pulsando = true)
        Spacer(Modifier.padding(horizontal = 4.dp))
        Text("Pensando…", style = MaterialTheme.typography.bodyMedium, color = Paleta.Secundario)
    }
}
