package dev.jarvis.companion.ui

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject
import java.text.NumberFormat
import java.util.Locale

private val ptBR = Locale("pt", "BR")
fun brl(v: Double?): String = if (v == null || v.isNaN()) "—" else NumberFormat.getCurrencyInstance(ptBR).format(v)
fun JSONArray?.itens(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }

@Composable
fun Vazio(msg: String) {
    Text(msg, style = MaterialTheme.typography.bodyMedium, color = Paleta.Secundario, modifier = Modifier.padding(vertical = 4.dp))
}

@Composable
fun LinhaDupla(a: String, b: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 7.dp)) {
        Text(a, style = MaterialTheme.typography.bodyMedium, color = Paleta.Secundario, modifier = Modifier.width(100.dp))
        Text(b, style = MaterialTheme.typography.bodyMedium, color = Paleta.Texto, modifier = Modifier.weight(1f))
    }
}
