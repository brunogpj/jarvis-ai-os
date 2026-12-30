package dev.jarvis.companion.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import dev.jarvis.companion.Cofre
import dev.jarvis.companion.LinhaDoTempo
import dev.jarvis.companion.LinhaDoTempo.Item
import dev.jarvis.companion.Painel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

private val pt = Locale("pt", "BR")

/** Os dados do painel, os mesmos para Hoje, Finanças e Mais: o que está guardado aparece na hora e a rede atualiza por cima. */
class DadosPainel(private val ctx: android.content.Context, private val escopo: CoroutineScope) {
    var d by mutableStateOf<JSONObject?>(Painel.cache(ctx)); private set
    var buscando by mutableStateOf(false); private set
    var erro by mutableStateOf<String?>(null); private set
    var idade by mutableLongStateOf(Painel.idadeMs(ctx)); private set
    fun atualizar() {
        if (buscando) return
        buscando = true; erro = null
        escopo.launch(Dispatchers.IO) {
            val r = Painel.buscar(ctx)
            withContext(Dispatchers.Main) { buscando = false; if (r == null) erro = "Não consegui atualizar agora." else d = r; idade = Painel.idadeMs(ctx) }
        }
    }
    fun envelhecer() { idade = Painel.idadeMs(ctx) }
}

@Composable
fun lembrarPainel(): DadosPainel {
    val ctx = LocalContext.current.applicationContext
    val escopo = rememberCoroutineScope()
    val p = remember { DadosPainel(ctx, escopo) }
    LaunchedEffect(Unit) { while (true) { p.envelhecer(); if (p.d == null || p.idade > 600_000) p.atualizar(); delay(60_000) } }
    return p
}

@Composable
fun SituacaoDosDados(p: DadosPainel, modifier: Modifier = Modifier) {
    val falha = p.erro != null
    Row(modifier.clip(RoundedCornerShape(14.dp)).clickable { p.atualizar() }.heightIn(min = 44.dp).padding(end = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        if (p.buscando) CircularProgressIndicator(Modifier.size(14.dp), color = Paleta.Destaque, strokeWidth = 2.dp)
        else Icone(Icones.Atualizar, if (falha) Paleta.Atencao else Paleta.Secundario, 16.dp)
        Text(if (p.buscando) "Atualizando…" else p.erro?.let { "$it Tocar para tentar." } ?: if (p.d == null) "Ainda sem dados. Tocar para buscar." else "Atualizado " + if (p.idade < 90_000) "agora" else if (p.idade < 5_400_000) "há ${p.idade / 60_000} min" else "há ${p.idade / 3_600_000} h",
            style = MaterialTheme.typography.bodySmall, color = if (falha) Paleta.Atencao else Paleta.Secundario, modifier = Modifier.padding(start = 8.dp))
    }
}

@Composable
fun TituloSecao(t: String, modifier: Modifier = Modifier) = Text(t, style = MaterialTheme.typography.titleMedium, color = Paleta.Texto, modifier = modifier.padding(top = 26.dp, bottom = 4.dp))

@Composable
fun BotaoFino(texto: String, onClick: () -> Unit) {
    Box(Modifier.heightIn(min = 44.dp).clip(RoundedCornerShape(22.dp)).border(1.dp, Paleta.Borda, RoundedCornerShape(22.dp)).clickable(onClick = onClick).padding(horizontal = 16.dp), contentAlignment = Alignment.Center) {
        Text(texto, style = MaterialTheme.typography.labelLarge, color = Paleta.Destaque)
    }
}

fun eventosDe(d: JSONObject) = d.optJSONArray("eventos").itens().map { LinhaDoTempo.Evento(it.optString("inicio"), it.optString("titulo"), if (it.isNull("local")) "" else it.optString("local"), it.optBoolean("diaTodo")) }
fun alertasDe(d: JSONObject) = d.optJSONArray("alertasVoz").itens().map { a ->
    val dias = a.optJSONArray("dias")
    LinhaDoTempo.Alerta(a.optInt("hora"), a.optInt("minuto"), if (dias == null) emptyList() else (0 until dias.length()).map { dias.optInt(it) }, a.optString("texto"), a.optBoolean("dinamico"), if (a.isNull("data")) "" else a.optString("data"))
}

/** A primeira tela (0.24.0): o dia numa linha do tempo, o que precisa dele e o que o Jarvis já fez. */
@Composable
fun HojeTela(estado: EstadoApp, p: DadosPainel, modifier: Modifier = Modifier) {
    val ctx = LocalContext.current
    val rolagem = rememberScrollState()
    LaunchedEffect(estado.rolar) { if (estado.rolar >= 0) { delay(500); rolagem.scrollTo(estado.rolar) } }
    val relogio by produceState(System.currentTimeMillis()) { while (true) { delay(20_000); value = System.currentTimeMillis() } }
    val cal = Calendar.getInstance().apply { timeInMillis = relogio }
    val agora = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
    val data = Date(relogio)
    val d = p.d
    val dia = SimpleDateFormat("dd/MM", pt).format(data)
    val itens = remember(d, dia) { if (d == null) emptyList() else LinhaDoTempo.doDia(eventosDe(d), alertasDe(d), dia, SimpleDateFormat("yyyy-MM-dd", Locale.US).format(data), cal.get(Calendar.DAY_OF_WEEK) - 1) }

    Column(modifier.fillMaxSize().verticalScroll(rolagem).padding(horizontal = 20.dp)) {
        Text(SimpleDateFormat("EEEE, d 'de' MMMM", pt).format(data).replaceFirstChar { it.uppercase() }, style = MaterialTheme.typography.bodyMedium, color = Paleta.Secundario, modifier = Modifier.padding(top = 18.dp))
        val saud = when (cal.get(Calendar.HOUR_OF_DAY)) { in 5..11 -> "Bom dia"; in 12..17 -> "Boa tarde"; else -> "Boa noite" }
        Text(saud + ", " + (d?.optString("nome")?.trim()?.substringBefore(' ')?.ifBlank { null } ?: "Bruno"), style = MaterialTheme.typography.headlineMedium, color = Paleta.Texto)

        val passados = itens.filter { it.min in 0 until agora }
        val seguintes = itens.filter { it.min >= agora }
        val contas = d?.optJSONObject("financas")?.optJSONArray("vencimentos").itens().filter { it.optBoolean("hoje") || it.optBoolean("atrasada") }
        if (d != null) {
            val nComp = seguintes.count { it.compromisso }
            val frase = when { nComp == 0 -> "Sem compromissos na agenda até o fim do dia"; nComp == 1 -> "Um compromisso pela frente"; else -> "$nComp compromissos pela frente" } +
                when (contas.size) { 0 -> "."; 1 -> " e uma conta para resolver."; else -> " e ${contas.size} contas para resolver." }
            Text(frase, style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto2, modifier = Modifier.padding(top = 4.dp))
        }
        SituacaoDosDados(p)

        if (d != null) {
            itens.filter { it.min < 0 }.forEach { Text("Hoje o dia todo: ${it.titulo}", style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto2, modifier = Modifier.padding(bottom = 8.dp)) }
            var verPassados by remember { mutableStateOf(false) }
            if (passados.size > 2) Text(if (verPassados) "Esconder o que já passou" else "Ver o que já passou (${passados.size})", style = MaterialTheme.typography.labelLarge, color = Paleta.Destaque,
                modifier = Modifier.clip(RoundedCornerShape(12.dp)).clickable { verPassados = !verPassados }.padding(vertical = 12.dp).padding(end = 12.dp))
            val antes = if (passados.size <= 2 || verPassados) passados else emptyList()
            antes.forEachIndexed { i, it -> Marco(it, i > 0, true, passado = true) }
            Agora(agora, seguintes.firstOrNull(), antes.isNotEmpty(), seguintes.size > 1)
            seguintes.drop(1).forEachIndexed { i, it -> Marco(it, true, i < seguintes.size - 2, passado = false) }

            if (contas.isNotEmpty()) {
                TituloSecao("Contas")
                contas.forEach { o ->
                    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(o.optString("nome"), style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto)
                            Text((if (o.optBoolean("atrasada")) "Venceu dia ${o.optInt("dia")}" else "Vence hoje") + " · " + valor(o.optDouble("valor")), style = MaterialTheme.typography.bodyMedium, color = if (o.optBoolean("atrasada")) Paleta.Erro else Paleta.Atencao)
                        }
                        // O toque só abre a pergunta: quem marca a conta é o "sim" dele, no Chat.
                        BotaoFino("Paguei") { estado.dizer("paguei a conta " + o.optString("nome")) }
                    }
                }
            }

            val tarefas = d.optJSONArray("tarefas").itens()
            if (tarefas.isNotEmpty()) {
                TituloSecao("Tarefas")
                tarefas.forEach { Linha(it.optString("titulo")) }
            }

            val nAut = d.optJSONArray("autorizacoes")?.length() ?: 0
            if (nAut > 0) { TituloSecao("Esperando você"); Linha(if (nAut == 1) "Uma autorização pendente" else "$nAut autorizações pendentes") { estado.secao = "autorizacoes"; estado.aba = Aba.MAIS } }

            val feitas = d.optJSONObject("financas")?.optJSONArray("ultimas").itens()
            if (feitas.isNotEmpty()) {
                TituloSecao("O Jarvis já fez")
                feitas.forEachIndexed { i, o ->
                    Row(Modifier.fillMaxWidth().heightIn(min = 52.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text((if (Cofre.aberto) o.optString("desc") else Cofre.tapar(o.optString("desc"))).replaceFirstChar { it.uppercase() }, style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto2)
                            Text(o.optString("quando"), style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario)
                        }
                        if (i == 0) Text("Desfazer", style = MaterialTheme.typography.labelLarge, color = Paleta.Destaque, modifier = Modifier.clip(RoundedCornerShape(12.dp)).clickable { estado.dizer("desfaz") }.padding(horizontal = 10.dp, vertical = 14.dp))
                    }
                }
            }

            val depois = eventosDe(d).filter { !it.inicio.startsWith(dia) }
            if (depois.isNotEmpty()) {
                TituloSecao("Próximos dias")
                depois.forEach { LinhaDupla(if (it.diaTodo) it.inicio.take(5) else it.inicio, it.titulo) }
            }
        }
        Spacer(Modifier.height(36.dp))
    }
}

/** Valor em reais, tapado enquanto o cofre está fechado. */
@Composable
fun valor(v: Double): String = if (Cofre.aberto) brl(v) else Cofre.TAPADO

@Composable
private fun Linha(t: String, aoTocar: (() -> Unit)? = null) {
    Row((if (aoTocar != null) Modifier.clip(RoundedCornerShape(12.dp)).clickable(onClick = aoTocar) else Modifier).fillMaxWidth().heightIn(min = 44.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(t, style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto, modifier = Modifier.weight(1f))
        if (aoTocar != null) Icone(Icones.Seta, Paleta.Secundario, 18.dp)
    }
}

private fun Modifier.trilho(acima: Boolean, abaixo: Boolean, centro: Float? = null) = drawBehind {
    val x = size.width / 2; val y = centro?.dp?.toPx() ?: (size.height / 2)
    if (acima) drawLine(Paleta.Borda, Offset(x, 0f), Offset(x, y), 2.dp.toPx())
    if (abaixo) drawLine(Paleta.Borda, Offset(x, y), Offset(x, size.height), 2.dp.toPx())
}

@Composable
private fun Marco(it: Item, acima: Boolean, abaixo: Boolean, passado: Boolean) {
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min).semantics(mergeDescendants = true) {}, verticalAlignment = Alignment.CenterVertically) {
        Text(LinhaDoTempo.hora(it.min), style = MaterialTheme.typography.labelLarge, color = Paleta.Secundario, textAlign = TextAlign.End, modifier = Modifier.width(48.dp))
        Box(Modifier.width(44.dp).fillMaxHeight().trilho(acima, abaixo), contentAlignment = Alignment.Center) {
            Box(Modifier.size(11.dp).clip(CircleShape).background(if (passado) Paleta.Borda else Paleta.Fundo).border(2.dp, if (passado) Paleta.Borda else if (it.compromisso) Paleta.Destaque else Paleta.Secundario, CircleShape))
        }
        Column(Modifier.weight(1f).heightIn(min = 48.dp).padding(vertical = 6.dp), verticalArrangement = Arrangement.Center) {
            Text(it.titulo, style = MaterialTheme.typography.bodyLarge, color = if (passado) Paleta.Secundario else Paleta.Texto)
            if (it.sub.isNotBlank()) Text(it.sub, style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario)
        }
    }
}

/** O orbe marca o "agora" e traz o próximo item do dia. */
@Composable
private fun Agora(agora: Int, prox: Item?, acima: Boolean, abaixo: Boolean) {
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min)) {
        Text(LinhaDoTempo.hora(agora), style = MaterialTheme.typography.labelLarge, color = Paleta.Destaque, textAlign = TextAlign.End, modifier = Modifier.width(48.dp).padding(top = 20.dp))
        Box(Modifier.width(44.dp).fillMaxHeight().trilho(acima, abaixo, 28f), contentAlignment = Alignment.TopCenter) {
            Box(Modifier.padding(top = 8.dp).size(40.dp).clip(CircleShape).background(Paleta.Fundo), contentAlignment = Alignment.Center) { Orbe(40.dp) }
        }
        Column(Modifier.weight(1f).padding(vertical = 6.dp).clip(RoundedCornerShape(18.dp)).background(Paleta.Cartao).padding(horizontal = 16.dp, vertical = 14.dp)) {
            if (prox == null) {
                Text("Nada mais marcado hoje", style = MaterialTheme.typography.titleMedium, color = Paleta.Texto)
                Text("O resto do dia é seu.", style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto2)
            } else {
                Text(LinhaDoTempo.falta(prox.min, agora), style = MaterialTheme.typography.labelLarge, color = Paleta.Destaque)
                Text(prox.titulo, style = MaterialTheme.typography.headlineSmall, color = Paleta.Texto)
                Text("Às " + LinhaDoTempo.hora(prox.min) + if (prox.sub.isNotBlank()) ", ${prox.sub}" else "", style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto2)
            }
        }
    }
}
