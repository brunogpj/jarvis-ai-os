package dev.jarvis.companion.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.jarvis.companion.AckQueue
import dev.jarvis.companion.Biblia
import dev.jarvis.companion.BuildConfigVersao
import dev.jarvis.companion.Cofre
import dev.jarvis.companion.Config
import dev.jarvis.companion.LinhaDoTempo
import dev.jarvis.companion.NotificacaoService
import dev.jarvis.companion.Saude
import dev.jarvis.companion.UltimaFala
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Mais (0.24.0): o que não é do dia a dia, em lista. Cada linha abre a sua seção; o voltar do celular volta à lista. */
@Composable
fun MaisTela(estado: EstadoApp, p: DadosPainel, modifier: Modifier = Modifier) {
    if (estado.secao.isNotEmpty()) {
        BackHandler { estado.secao = "" }
        Column(modifier.fillMaxSize()) {
            Row(Modifier.padding(start = 8.dp, top = 8.dp).clip(RoundedCornerShape(24.dp)).clickable { estado.secao = "" }.heightIn(min = 48.dp).padding(start = 8.dp, end = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                Icone(Icones.Voltar, Paleta.Destaque, 20.dp); Text("Mais", style = MaterialTheme.typography.labelLarge, color = Paleta.Destaque, modifier = Modifier.padding(start = 6.dp))
            }
            when (estado.secao) {
                "aparelho" -> DispositivoTela(estado)
                "documento" -> DocumentoTela(estado)
                "estudio" -> EstudioTela()
                "jogos" -> JogosTela()
                "musicas" -> MusicasTela(estado)
                "biblia" -> BibliaTela()
                else -> Secao(estado.secao, p)
            }
        }
        return
    }
    val ctx = LocalContext.current
    val d = p.d
    val faltam = Saude.permissoes(ctx).count { it.critica && !it.ok }
    val certo = Config.pareado(ctx) && faltam == 0 && NotificacaoService.ligada && AckQueue.pendentes(ctx) == 0
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
        Text("Mais", style = MaterialTheme.typography.headlineMedium, color = Paleta.Texto, modifier = Modifier.padding(top = 18.dp, bottom = 10.dp))
        Atalho(Icones.Leitor, "Ler documento", "NF-e, CT-e, boleto e comprovante de Pix") { estado.secao = "documento" }
        Atalho(Icones.Imagem, "Estúdio de imagens", "Cria e edita, com o preço antes") { estado.secao = "estudio" }
        val (bl, bc) = Biblia.posicao(ctx)
        Atalho(Icones.Livro, "Bíblia", Biblia.livros[bl].nome + " $bc" + if (Biblia.comecou(ctx)) ", de onde você parou" else "") { estado.secao = "biblia" }
        Atalho(Icones.Jogo, "Radar de jogos", "Novidades dos seus jogos") { estado.secao = "jogos" }
        Atalho(Icones.Nota, "Músicas", "Três sugestões por dia") { estado.secao = "musicas" }
        // o widget antigo e o "Hoje" se confundem na lista do sistema: aqui ele entra com um toque
        var temWidget by remember { mutableStateOf(dev.jarvis.companion.WidgetHoje.ids(ctx).isNotEmpty()) }
        androidx.lifecycle.compose.LifecycleResumeEffect(Unit) { temWidget = dev.jarvis.companion.WidgetHoje.ids(ctx).isNotEmpty(); onPauseOrDispose { } }
        if (!temWidget) Atalho(Icones.Hoje, "Widget Hoje", "Colocar o próximo compromisso na tela inicial") { temWidget = true; dev.jarvis.companion.WidgetHoje.fixar(ctx) }   // some logo: dois toques criavam dois widgets
        Spacer(Modifier.height(14.dp)); Divisor(); Spacer(Modifier.height(14.dp))
        val nNot = d?.optJSONArray("notificacoes")?.length() ?: 0
        Atalho(Icones.Sino, "Avisos do celular", if (nNot == 0) "Nada por enquanto" else "Os $nNot mais recentes") { estado.secao = "avisos" }
        val nEm = if (d == null || d.isNull("emailsNaoLidos")) -1 else d.optInt("emailsNaoLidos")
        Atalho(Icones.Carta, "E-mails", if (nEm < 0) "Sem informação agora" else if (nEm == 0) "Caixa em dia" else if (nEm == 1) "1 não lido" else "$nEm não lidos") { estado.secao = "emails" }
        val nAl = d?.optJSONArray("alertasVoz")?.length() ?: 0
        Atalho(Icones.Som, "Alertas de voz", if (nAl == 0) "Nenhum agendado" else "$nAl agendados") { estado.secao = "alertas" }
        val nAu = d?.optJSONArray("autorizacoes")?.length() ?: 0
        Atalho(Icones.Chave, "Autorizações", if (nAu == 0) "Nenhuma esperando" else "$nAu esperando você") { estado.secao = "autorizacoes" }
        Atalho(Icones.Celular, "Aparelho e voz", if (certo) "Tudo certo. Voz, viagem, WhatsApp e cerca de casa" else "Há algo para olhar", !certo) { estado.secao = "aparelho" }
        SituacaoDosDados(p, Modifier.padding(top = 14.dp))
        Text("Jarvis " + BuildConfigVersao.NOME.substringBefore("-"), style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario, modifier = Modifier.padding(bottom = 36.dp))
    }
}

@Composable
private fun Atalho(i: ImageVector, titulo: String, sub: String, atencao: Boolean = false, aoTocar: () -> Unit) {
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).clickable(onClick = aoTocar).heightIn(min = 68.dp), verticalAlignment = Alignment.CenterVertically) {
        Icone(i, Paleta.Destaque, 24.dp)
        Column(Modifier.weight(1f).padding(horizontal = 16.dp)) {
            Text(titulo, style = MaterialTheme.typography.titleMedium, color = Paleta.Texto)
            Text(sub, style = MaterialTheme.typography.bodyMedium, color = if (atencao) Paleta.Atencao else Paleta.Secundario)
        }
        Icone(Icones.Seta, Paleta.Secundario, 18.dp)
    }
}

@Composable
private fun Secao(qual: String, p: DadosPainel) {
    val ctx = LocalContext.current
    val d = p.d
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
        Text(when (qual) { "avisos" -> "Avisos do celular"; "emails" -> "E-mails"; "alertas" -> "Alertas de voz"; else -> "Autorizações" }, style = MaterialTheme.typography.headlineMedium, color = Paleta.Texto, modifier = Modifier.padding(bottom = 10.dp))
        when (qual) {
            "avisos" -> {
                val nt = d?.optJSONArray("notificacoes").itens().sortedByDescending { it.optLong("em") }
                if (nt.isEmpty()) Vazio("Nada por enquanto.")
                val fmt = SimpleDateFormat("dd/MM HH:mm", Locale("pt", "BR"))
                nt.forEachIndexed { i, o ->
                    if (i > 0) Divisor()
                    val titulo = o.optString("titulo"); val texto = o.optString("texto"); val sigilo = Cofre.temValor("$titulo $texto")
                    fun ver(t: String) = if (Cofre.aberto) t else Cofre.tapar(t)
                    val falar = { UltimaFala.repetir(ctx, listOf("Notificação do " + o.optString("app") + ".", titulo, texto).filter { it.isNotBlank() }.joinToString(" ")) }
                    Row(Modifier.padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(o.optString("app") + " · " + fmt.format(Date(o.optLong("em"))), style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario)
                            if (titulo.isNotBlank()) Text(ver(titulo), style = MaterialTheme.typography.titleSmall, color = Paleta.Texto, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            if (texto.isNotBlank()) Text(ver(texto), style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto2, maxLines = 3, overflow = TextOverflow.Ellipsis)
                        }
                        Box(Modifier.size(48.dp).clip(CircleShape).clickable { if (sigilo) Cofre.abrir(ctx, "Ouvir um aviso com valores") { falar() } else falar() }, contentAlignment = Alignment.Center) { Icone(Icones.Som, Paleta.Destaque, 20.dp, "Ouvir") }
                    }
                }
            }
            "emails" -> {
                val em = d?.optJSONArray("emails").itens()
                if (em.isEmpty()) Vazio("Nenhum e-mail novo.")
                em.forEachIndexed { i, o -> if (i > 0) Divisor(); Par(o.optString("de"), o.optString("assunto")) }
            }
            "alertas" -> {
                val nomes = arrayOf("dom", "seg", "ter", "qua", "qui", "sex", "sáb")
                val av = d?.let { alertasDe(it) }.orEmpty().sortedBy { it.hora * 60 + it.minuto }
                if (av.isEmpty()) Vazio("Nenhum alerta de voz agendado.")
                av.forEachIndexed { i, a ->
                    if (i > 0) Divisor()
                    val quando = if (a.dias.isEmpty()) (if (a.data.isBlank()) "todo dia" else "uma vez") else if (a.dias == listOf(1, 2, 3, 4, 5)) "segunda a sexta" else a.dias.joinToString(", ") { nomes[it.coerceIn(0, 6)] }
                    Par(LinhaDoTempo.hora(a.hora * 60 + a.minuto) + " · " + quando, LinhaDoTempo.tituloDoAlerta(a.texto, a.dinamico))
                }
            }
            else -> {
                val au = d?.optJSONArray("autorizacoes").itens()
                if (au.isEmpty()) Vazio("Nenhuma autorização esperando você.")
                au.forEachIndexed { i, o -> if (i > 0) Divisor(); Par(o.optString("de"), o.optString("pedido")) }
            }
        }
        Spacer(Modifier.height(36.dp))
    }
}

@Composable
private fun Par(a: String, b: String) = Column(Modifier.fillMaxWidth().padding(vertical = 10.dp)) {
    Text(a, style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario)
    Text(b, style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto)
}
