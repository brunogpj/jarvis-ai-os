package dev.jarvis.companion.ui

import android.content.Intent
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.jarvis.companion.AoVivoActivity
import dev.jarvis.companion.Cofre
import dev.jarvis.companion.ConversaActivity
import kotlinx.coroutines.delay

/** As abas pelo nome: o número também chega por ADB (--ei aba) e pelos avisos que abrem o Chat. */
object Aba { const val HOJE = 0; const val CHAT = 1; const val FINANCAS = 2; const val MAIS = 3 }

/** Estado que a Activity e os ganchos de ADB (--ei aba, --ei rolar) compartilham com as telas. */
class EstadoApp {
    var aba by mutableIntStateOf(Aba.HOJE)
    var rolar by mutableIntStateOf(-1)
    /** Seção aberta dentro de Mais ("" = a lista). */
    var secao by mutableStateOf("")
    /** Frase que um botão de outra aba manda pelo Chat ("paguei a conta X", "desfaz"): a pergunta e o "sim" ficam à vista. */
    var pedido by mutableStateOf<String?>(null)
    fun dizer(frase: String) { pedido = frase; aba = Aba.CHAT }
    /** Seletores do "+" do Chat; a Activity cria, porque o Android só deixa registrá-los no onCreate. */
    var anexador: dev.jarvis.companion.Anexador? = null
}

@Composable
fun JarvisApp(estado: EstadoApp) {
    val ctx = LocalContext.current
    val painel = lembrarPainel()
    LaunchedEffect(Unit) { while (true) { delay(5000); Cofre.verificar(Cofre.atividade(ctx)) } }

    Scaffold(containerColor = Paleta.Fundo, contentWindowInsets = WindowInsets(0), bottomBar = { Barra(estado) }) { pad ->
        Box(Modifier.padding(pad).consumeWindowInsets(pad).background(Paleta.Fundo).statusBarsPadding().imePadding()) {
            Crossfade(targetState = estado.aba, animationSpec = tween(160), label = "aba") { aba ->
                when (aba) {
                    Aba.HOJE -> HojeTela(estado, painel)
                    Aba.CHAT -> ChatTela(estado)
                    Aba.FINANCAS -> FinancasTela(estado, painel)
                    else -> MaisTela(estado, painel)
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun Barra(estado: EstadoApp) {
    val ctx = LocalContext.current
    val toque = LocalHapticFeedback.current
    Row(Modifier.fillMaxWidth().background(Paleta.Fundo).drawBehind { drawLine(Paleta.Divisor, Offset(0f, 0f), Offset(size.width, 0f), 1.dp.toPx()) }
        .navigationBarsPadding().height(72.dp), verticalAlignment = Alignment.CenterVertically) {
        ItemBarra(estado, Aba.HOJE, "Hoje", Icones.Hoje)
        ItemBarra(estado, Aba.CHAT, "Chat", Icones.Chat)
        // O orbe fala com o Jarvis de qualquer aba: tocar abre o Ao vivo; segurar faz uma pergunta só.
        Box(Modifier.padding(horizontal = 4.dp).size(60.dp).clip(CircleShape).background(Paleta.CartaoAlto).border(1.dp, Paleta.Borda, CircleShape)
            .combinedClickable(role = Role.Button, onLongClickLabel = "Fazer uma pergunta só",
                onLongClick = { toque.performHapticFeedback(HapticFeedbackType.LongPress); ctx.startActivity(Intent(ctx, ConversaActivity::class.java)) },
                onClick = { toque.performHapticFeedback(HapticFeedbackType.TextHandleMove); ctx.startActivity(Intent(ctx, AoVivoActivity::class.java).putExtra(AoVivoActivity.EXTRA_AUTO, true)) })
            .semantics { contentDescription = "Falar com o Jarvis" }, contentAlignment = Alignment.Center) { Orbe(52.dp) }
        ItemBarra(estado, Aba.FINANCAS, "Finanças", Icones.Financas)
        ItemBarra(estado, Aba.MAIS, "Mais", Icones.Mais)
    }
}

@Composable
private fun RowScope.ItemBarra(estado: EstadoApp, aba: Int, nome: String, icone: ImageVector) {
    val toque = LocalHapticFeedback.current
    val sel = estado.aba == aba
    val cor = if (sel) Paleta.Destaque else Paleta.Secundario
    Column(Modifier.weight(1f).fillMaxHeight().selectable(selected = sel, role = Role.Tab) {
        toque.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        if (sel && aba == Aba.MAIS) estado.secao = ""      // tocar de novo em Mais volta à lista
        estado.aba = aba; estado.rolar = -1
    }, verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Icone(icone, cor, 24.dp)
        Text(nome, style = MaterialTheme.typography.labelMedium, color = cor, maxLines = 1, modifier = Modifier.padding(top = 4.dp))
    }
}
