package dev.jarvis.companion.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.jarvis.companion.Biblia
import dev.jarvis.companion.Gostos
import dev.jarvis.companion.UltimaFala
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@Composable
fun Opcao(nome: String, sel: Boolean, aoTocar: () -> Unit) {
    val forma = RoundedCornerShape(22.dp)
    Box(Modifier.heightIn(min = 44.dp).clip(forma).background(if (sel) Paleta.DestaqueSuave else Paleta.Fundo).border(1.dp, if (sel) Paleta.Destaque else Paleta.Borda, forma)
        .selectable(selected = sel, role = Role.RadioButton, onClick = aoTocar).padding(horizontal = 16.dp), contentAlignment = Alignment.Center) {
        Text(nome, style = MaterialTheme.typography.labelLarge, color = if (sel) Paleta.Destaque else Paleta.Texto2)
    }
}

private object Radar { var lista: List<Gostos.Noticia>? = null; var em = 0L }

@Composable
fun JogosTela() {
    val ctx = LocalContext.current
    var lista by remember { mutableStateOf(Radar.lista) }
    var falhou by remember { mutableStateOf(false) }
    var vez by remember { mutableIntStateOf(0) }
    LaunchedEffect(vez) {
        if (Radar.lista != null && vez == 0 && System.currentTimeMillis() - Radar.em < 3_600_000) return@LaunchedEffect
        falhou = false
        val r = withContext(Dispatchers.IO) { if (Gostos.lista(ctx, "jogos").isEmpty()) Gostos.buscar(ctx); Gostos.radar(Gostos.jogos(ctx)) }
        if (r == null) falhou = true else { Radar.lista = r; Radar.em = System.currentTimeMillis(); lista = r }
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 20.dp, end = 20.dp, bottom = 36.dp)) {
        item {
            Text("Radar de jogos", style = MaterialTheme.typography.headlineMedium, color = Paleta.Texto)
            Text("O que saiu nas últimas três semanas sobre os seus jogos.", style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto2, modifier = Modifier.padding(top = 4.dp, bottom = 10.dp))
            if (falhou) BotaoFino("Sem conexão com as notícias. Tentar de novo") { vez++ }
            else if (lista == null) CircularProgressIndicator(Modifier.padding(top = 16.dp).size(22.dp), color = Paleta.Destaque, strokeWidth = 2.dp)
            else if (lista!!.isEmpty()) Vazio("Nada de novo nesses assuntos.")
        }
        items(lista.orEmpty()) { n ->
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable { abrirLink(ctx, n.link) }.padding(vertical = 12.dp)) {
                Text(n.titulo, style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto)
                val dias = ((System.currentTimeMillis() - n.em) / 86_400_000).toInt()
                Text(n.fonte + if (n.em == 0L) "" else ", " + when (dias) { 0 -> "hoje"; 1 -> "ontem"; else -> "há $dias dias" }, style = MaterialTheme.typography.bodyMedium, color = Paleta.Secundario, modifier = Modifier.padding(top = 2.dp))
            }
            Divisor()
        }
    }
}

@Composable
fun MusicasTela(estado: EstadoApp) {
    val ctx = LocalContext.current
    var todos by remember { mutableStateOf(Gostos.lista(ctx, "musicas")) }
    var buscou by remember { mutableStateOf(todos.isNotEmpty()) }
    LaunchedEffect(Unit) { withContext(Dispatchers.IO) { Gostos.buscar(ctx) }; todos = Gostos.lista(ctx, "musicas"); buscou = true }
    fun ouvir(a: String) {
        val u = Uri.parse("https://open.spotify.com/search/" + Uri.encode(a))
        try { ctx.startActivity(Intent(Intent.ACTION_VIEW, u).setPackage("com.spotify.music")) } catch (e: Exception) { abrirLink(ctx, u.toString()) }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
        Text("Músicas", style = MaterialTheme.typography.headlineMedium, color = Paleta.Texto)
        if (todos.isEmpty()) { Text(if (buscou) "Ainda não tenho a sua lista de artistas." else "Buscando a sua lista…", style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto2, modifier = Modifier.padding(top = 8.dp)); return@Column }
        Text("Para hoje", style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto2, modifier = Modifier.padding(top = 4.dp, bottom = 6.dp))
        Gostos.doDia(todos).forEach { a ->
            Row(Modifier.fillMaxWidth().heightIn(min = 72.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f).padding(end = 10.dp)) {
                    Text(a, style = MaterialTheme.typography.titleMedium, color = Paleta.Texto)
                    Text("Pedir parecidas", style = MaterialTheme.typography.labelLarge, color = Paleta.Destaque, modifier = Modifier.clip(RoundedCornerShape(10.dp)).clickable { estado.dizer("Me sugira cinco músicas parecidas com o estilo de $a, de outros artistas, com uma frase sobre cada uma.") }.padding(vertical = 12.dp))
                }
                BotaoFino("Ouvir") { ouvir(a) }
            }
            Divisor()
        }
        TituloSecao("Toda a lista")
        todos.forEach { a -> Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable { ouvir(a) }.heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) { Text(a, style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto2) } }
        Spacer(Modifier.height(36.dp))
    }
}

@Composable
fun BibliaTela() {
    val ctx = LocalContext.current
    var pos by remember { mutableStateOf(Biblia.posicao(ctx)) }
    var versos by remember { mutableStateOf<List<Pair<Int, String>>?>(null) }
    var falhou by remember { mutableStateOf(false) }
    var vez by remember { mutableIntStateOf(0) }
    var escolhendo by remember { mutableIntStateOf(0) }     // 0 fechado, 1 livro, 2 capítulo
    var livroNovo by remember { mutableIntStateOf(0) }
    var parte by remember(pos) { mutableIntStateOf(0) }
    val (l, c) = pos; val livro = Biblia.livros[l]; val titulo = livro.nome + " " + c
    val lista = rememberLazyListState()
    LaunchedEffect(pos, vez) {
        versos = null; falhou = false
        val v = withContext(Dispatchers.IO) { Biblia.capitulo(ctx, l, c) }
        versos = v; falhou = v == null
        if (v != null) { Biblia.guardar(ctx, l, c); lista.scrollToItem(0) }
        Biblia.seguinte(l, c)?.let { (a, b) -> withContext(Dispatchers.IO) { Biblia.capitulo(ctx, a, b) } }     // o próximo já fica pronto, mesmo sem internet
    }
    LazyColumn(Modifier.fillMaxSize(), state = lista, contentPadding = PaddingValues(start = 20.dp, end = 20.dp, bottom = 36.dp)) {
        item {
            Text(titulo, style = MaterialTheme.typography.headlineMedium, color = Paleta.Texto)
            Row(Modifier.padding(vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                BotaoFino("Trocar") { escolhendo = 1 }
                versos?.let { v -> val ps = remember(v) { Biblia.paraOuvir(titulo, v) }
                    BotaoFino(if (parte == 0) "Ouvir" else if (parte < ps.size) "Ouvir a continuação" else "Ouvir de novo") { if (parte >= ps.size) parte = 0; UltimaFala.repetir(ctx, ps[parte]); parte++ } }
            }
            if (falhou) BotaoFino("Preciso da internet para baixar este capítulo. Tentar de novo") { vez++ }
            else if (versos == null) CircularProgressIndicator(Modifier.padding(top = 16.dp).size(22.dp), color = Paleta.Destaque, strokeWidth = 2.dp)
        }
        items(versos.orEmpty()) { (n, t) ->
            Text(buildAnnotatedString { withStyle(SpanStyle(color = Paleta.Destaque, fontSize = 13.sp)) { append("$n  ") }; append(t) }, style = MaterialTheme.typography.bodyLarge.copy(fontSize = 18.sp, lineHeight = 29.sp), color = Paleta.Texto, modifier = Modifier.padding(vertical = 5.dp))
        }
        if (versos != null) item {
            Row(Modifier.fillMaxWidth().padding(top = 18.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                Biblia.anterior(l, c).let { a -> if (a != null) BotaoFino("Anterior") { pos = a } else Spacer(Modifier) }
                Biblia.seguinte(l, c)?.let { p -> Pilula("Próximo: ${Biblia.livros[p.first].nome} ${p.second}", onClick = { pos = p }, destaque = true) }
            }
            Text(Biblia.CREDITO, style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario, modifier = Modifier.padding(top = 18.dp))
        }
    }
    if (escolhendo > 0) AlertDialog(onDismissRequest = { escolhendo = 0 }, containerColor = Paleta.CartaoAlto,
        title = { Text(if (escolhendo == 1) "Livro" else Biblia.livros[livroNovo].nome, color = Paleta.Texto) },
        text = {
            LazyColumn(Modifier.heightIn(max = 420.dp), state = remember(escolhendo) { androidx.compose.foundation.lazy.LazyListState(if (escolhendo == 1) maxOf(0, l - 2) else 0) }) {
                if (escolhendo == 1) items(66) { i -> Text(Biblia.livros[i].nome, style = MaterialTheme.typography.bodyLarge, color = if (i == l) Paleta.Destaque else Paleta.Texto,
                    modifier = Modifier.fillMaxWidth().clickable { livroNovo = i; if (Biblia.livros[i].capitulos == 1) { pos = i to 1; escolhendo = 0 } else escolhendo = 2 }.padding(vertical = 13.dp)) }
                else items((1..Biblia.livros[livroNovo].capitulos).chunked(5)) { linha ->
                    Row(Modifier.fillMaxWidth()) { linha.forEach { n -> Box(Modifier.weight(1f).height(48.dp).clip(RoundedCornerShape(10.dp)).clickable { pos = livroNovo to n; escolhendo = 0 }, contentAlignment = Alignment.Center) { Text("$n", style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto) } }; repeat(5 - linha.size) { Spacer(Modifier.weight(1f)) } }
                }
            }
        },
        confirmButton = { TextButton({ escolhendo = 0 }) { Text("Fechar", color = Paleta.Secundario) } })
}
