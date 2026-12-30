package dev.jarvis.companion.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import dev.jarvis.companion.Cofre
import kotlinx.coroutines.delay
import org.json.JSONObject
import java.util.Locale

/** Finanças (0.24.0): com o cofre fechado, a tela mostra os nomes e tapa TODOS os números, inclusive a altura das barras. */
@Composable
fun FinancasTela(estado: EstadoApp, p: DadosPainel, modifier: Modifier = Modifier) {
    val ctx = LocalContext.current
    val rolagem = rememberScrollState()
    LaunchedEffect(estado.rolar) { if (estado.rolar >= 0) { delay(500); rolagem.scrollTo(estado.rolar) } }
    val aberto = Cofre.aberto
    val f = p.d?.optJSONObject("financas")
    fun num(k: String, o: JSONObject? = f): Double? = if (o == null || o.isNull(k)) null else o.optDouble(k).takeIf { !it.isNaN() }

    Column(modifier.fillMaxSize().verticalScroll(rolagem).padding(horizontal = 20.dp)) {
        Row(Modifier.fillMaxWidth().padding(top = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Finanças", style = MaterialTheme.typography.headlineMedium, color = Paleta.Texto, modifier = Modifier.weight(1f))
            Box(Modifier.size(48.dp).clip(CircleShape).clickable { if (aberto) Cofre.fechar(Cofre.atividade(ctx)) else Cofre.abrir(ctx) }, contentAlignment = Alignment.Center) {
                Icone(if (aberto) Icones.Olho else Icones.Cadeado, if (aberto) Paleta.Texto2 else Paleta.Destaque, 22.dp, if (aberto) "Esconder os valores" else "Mostrar os valores com a digital")
            }
        }
        SituacaoDosDados(p)
        if (f == null || !f.optBoolean("ok")) {
            if (f != null) Text(f.optString("erro", "A caderneta não respondeu.").replaceFirstChar { it.uppercase() }, style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto2, modifier = Modifier.padding(top = 12.dp))
            return@Column
        }

        Text("Livre hoje", style = MaterialTheme.typography.bodyMedium, color = Paleta.Secundario, modifier = Modifier.padding(top = 8.dp))
        Text(if (aberto) brl(num("livreHoje")) else Cofre.TAPADO, style = MaterialTheme.typography.displaySmall.copy(fontSize = androidx.compose.ui.unit.TextUnit(42f, androidx.compose.ui.unit.TextUnitType.Sp), lineHeight = androidx.compose.ui.unit.TextUnit(48f, androidx.compose.ui.unit.TextUnitType.Sp)), color = Paleta.Texto, maxLines = 1, softWrap = false)
        if (aberto) Text("Previsão para o fim do mês: " + brl(num("livreFim")), style = MaterialTheme.typography.bodyMedium, color = if ((num("livreFim") ?: 0.0) < 0) Paleta.Atencao else Paleta.Texto2, modifier = Modifier.padding(top = 2.dp))
        else {
            Text("Saldo, gastos e investimentos só aparecem com a sua digital ou o PIN do celular.", style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto2, modifier = Modifier.padding(top = 4.dp, bottom = 12.dp))
            Pilula("Mostrar valores", onClick = { Cofre.abrir(ctx) }, destaque = true)
        }

        val g = f.optJSONObject("gastos")
        if (g != null) {
            TituloSecao("Gastos")
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                listOf("hoje" to "Hoje", "semana" to "7 dias", "mes" to "Mês").forEach { (k, r) ->
                    Column(Modifier.weight(1f)) {
                        Text(r, style = MaterialTheme.typography.bodySmall, color = Paleta.Secundario)
                        Text(if (aberto) brl(num(k, g)) else "••••", style = MaterialTheme.typography.titleMedium, color = Paleta.Texto, maxLines = 1, softWrap = false)
                    }
                }
            }
            val dias = g.optJSONArray("dias").itens()
            if (dias.isNotEmpty()) Barras(dias.map { it.optString("dia") to it.optDouble("total", 0.0) }, aberto)
            val cats = g.optJSONArray("categorias").itens()
            if (cats.isNotEmpty()) {
                TituloSecao("Para onde foi no mês")
                val maior = cats.maxOf { it.optDouble("total", 0.0) }.coerceAtLeast(1.0)
                cats.forEach { c ->
                    Row(Modifier.fillMaxWidth().heightIn(min = 34.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(c.optString("nome"), style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto, maxLines = 1, modifier = Modifier.width(104.dp))
                        Box(Modifier.weight(1f).height(6.dp).clip(CircleShape).background(Paleta.Divisor)) {
                            if (aberto) Box(Modifier.fillMaxWidth((c.optDouble("total", 0.0) / maior).toFloat().coerceIn(0.02f, 1f)).fillMaxHeight().clip(CircleShape).background(androidx.compose.ui.graphics.Color(0xFF6B7BC8)))
                        }
                        Text(if (aberto) brl(c.optDouble("total")) else "••••", style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto2, textAlign = androidx.compose.ui.text.style.TextAlign.End, maxLines = 1, softWrap = false, modifier = Modifier.width(104.dp))
                    }
                }
            }
        }

        val venc = f.optJSONArray("vencimentos").itens()
        TituloSecao("Contas a pagar")
        if (venc.isEmpty()) Text("Nenhuma conta aberta neste mês.", style = MaterialTheme.typography.bodyMedium, color = Paleta.Secundario)
        venc.forEach { o ->
            val atrasada = o.optBoolean("atrasada"); val hoje = o.optBoolean("hoje")
            Row(Modifier.fillMaxWidth().heightIn(min = 56.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(o.optString("nome"), style = MaterialTheme.typography.bodyLarge, color = Paleta.Texto)
                    Text((if (atrasada) "Venceu dia ${o.optInt("dia")}" else if (hoje) "Vence hoje" else if (o.isNull("dia")) "Sem data" else "Dia ${o.optInt("dia")}") + " · " + valor(o.optDouble("valor")),
                        style = MaterialTheme.typography.bodyMedium, color = if (atrasada) Paleta.Erro else if (hoje) Paleta.Atencao else Paleta.Secundario)
                }
                BotaoFino("Paguei") { estado.dizer("paguei a conta " + o.optString("nome")) }
            }
        }
        if (f.optInt("nPendentes") > venc.size) Text("E mais ${f.optInt("nPendentes") - venc.size}, no total de " + valor(f.optDouble("aPagar")) + ".", style = MaterialTheme.typography.bodyMedium, color = Paleta.Secundario)

        TituloSecao("Investimentos")
        LinhaInfo("Investido", if (aberto) brl(num("investido")) else Cofre.TAPADO)
        LinhaInfo("Rendimento no ano", if (aberto) brl(num("rendimentoAno")) else Cofre.TAPADO)
        LinhaInfo("Reserva", if (!aberto) "••••" else num("reservaMeses")?.let { String.format(Locale("pt", "BR"), "%.1f meses de gastos", it) } ?: "—")
        Spacer(Modifier.height(36.dp))
    }
}

@Composable
private fun Barras(dias: List<Pair<String, Double>>, aberto: Boolean) {
    val maior = dias.maxOf { it.second }.coerceAtLeast(1.0)
    val fala = if (aberto) "Gastos por dia: " + dias.joinToString { it.first + " " + brl(it.second) } else "Gastos por dia, escondidos"
    Row(Modifier.fillMaxWidth().padding(top = 18.dp).height(128.dp).clearAndSetSemantics { contentDescription = fala }, horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.Bottom) {
        dias.forEachIndexed { i, (dia, v) ->
            val hoje = i == dias.lastIndex
            Column(Modifier.weight(1f).fillMaxHeight(), verticalArrangement = Arrangement.Bottom, horizontalAlignment = Alignment.CenterHorizontally) {
                Text(if (!aberto) "" else if (v <= 0) "–" else Math.round(v).toString(), style = MaterialTheme.typography.bodySmall, color = if (hoje) Paleta.Texto else Paleta.Secundario, maxLines = 1, softWrap = false)
                // fechado: todas iguais, porque a altura já contaria quanto foi gasto
                Box(Modifier.padding(vertical = 5.dp).width(22.dp).height(if (!aberto) 30.dp else (4 + 78 * v / maior).dp).clip(RoundedCornerShape(topStart = 5.dp, topEnd = 5.dp)).background(if (hoje && aberto) Paleta.Destaque else androidx.compose.ui.graphics.Color(0xFF33407A)))
                Text(if (hoje) "hoje" else dia, style = MaterialTheme.typography.bodySmall, color = if (hoje) Paleta.Texto else Paleta.Secundario, maxLines = 1, softWrap = false)
            }
        }
    }
}
