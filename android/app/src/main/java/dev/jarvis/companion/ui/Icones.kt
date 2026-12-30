package dev.jarvis.companion.ui

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** Ícones de traço próprios (0.24.0), no lugar dos emojis: mesma espessura, seguem a cor do texto e não mudam de um celular para outro. */
object Icones {
    private fun traco(d: String): ImageVector = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        .addPath(addPathNodes(d), stroke = SolidColor(Color.White), strokeLineWidth = 1.8f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round).build()

    val Hoje = traco("M4 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M4 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M6 8v8M12 6h8M12 12h5M12 18h8")
    val Chat = traco("M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-7l-4 4v-4H5a2 2 0 0 1 -2 -2V6a2 2 0 0 1 2 -2z")
    val Financas = traco("M5 20V11M12 20V4M19 20v-6")
    val Mais = traco("M5 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1H5a1 1 0 0 1 -1 -1V5a1 1 0 0 1 1 -1zM15 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1V5a1 1 0 0 1 1 -1zM5 14h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1H5a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1zM17 14v6M14 17h6")
    val Seta = traco("M9 5l7 7l-7 7")
    val Voltar = traco("M15 5l-7 7l7 7")
    val Som = traco("M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9a4.2 4.2 0 0 1 0 6M18.6 6.5a8 8 0 0 1 0 11")
    val Microfone = traco("M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1 -6 0V6a3 3 0 0 1 3 -3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3")
    val Enviar = traco("M12 19V5M6 11l6 -6l6 6")
    val Lixeira = traco("M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1 -13M10 11v5M14 11v5")
    val Olho = traco("M2.5 12S6 5.5 12 5.5S21.5 12 21.5 12S18 18.5 12 18.5S2.500 12 2.500 12zM9.2 12a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0 -5.6 0")
    val Cadeado = traco("M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1 -1 1H6a1 1 0 0 1 -1 -1v-7a1 1 0 0 1 1 -1zM8 11V8a4 4 0 0 1 8 0v3")
    val Sino = traco("M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4")
    val Carta = traco("M4 6h16v12H4zM4 7l8 6l8 -6")
    val Chave = traco("M12 3l7 3v5c0 5 -3 8 -7 10c-4 -2 -7 -5 -7 -10V6zM9 12l2 2l4 -4")
    val Celular = traco("M9 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2H9a2 2 0 0 1 -2 -2V5a2 2 0 0 1 2 -2zM11 18h2")
    val Leitor = traco("M4 8V5a1 1 0 0 1 1 -1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1 -1 1h-3M8 20H5a1 1 0 0 1 -1 -1v-3M8 8.5v7M11 8.5v7M13.500 8.5v7M16 8.5v7")
    val Imagem = traco("M5 4.5h14a1.500 1.500 0 0 1 1.500 1.500v12a1.500 1.500 0 0 1 -1.500 1.500H5a1.500 1.500 0 0 1 -1.500 -1.500V6A1.500 1.500 0 0 1 5 4.500zM4 17l5 -4l3.500 3l3 -2.500l4.500 3.500M7.500 9.500a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0 -3 0")
    val Livro = traco("M12 6.500C10 5 7 4.500 4 5v13c3 -0.500 6 0 8 1.500c2 -1.500 5 -2 8 -1.500V5c-3 -0.500 -6 0 -8 1.500zM12 6.500v13")
    val Jogo = traco("M8 7h8a5.500 5.500 0 0 1 0 11H8A5.500 5.500 0 0 1 8 7zM8 10.500v4M6 12.500h4M15 11.500h0.010M17 13.500h0.010")
    val Nota = traco("M9 18V6l10 -2v12M4 18a2.500 2.500 0 1 0 5 0a2.500 2.500 0 1 0 -5 0M14 16a2.500 2.500 0 1 0 5 0a2.500 2.500 0 1 0 -5 0")
    val Atualizar = traco("M20 12a8 8 0 1 1 -2.3 -5.700M20 4v4h-4")
}

@Composable
fun Icone(v: ImageVector, cor: Color, tamanho: Dp = 22.dp, descricao: String? = null, modifier: Modifier = Modifier) = Icon(v, descricao, modifier.size(tamanho), tint = cor)
