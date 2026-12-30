package dev.jarvis.companion

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import dev.jarvis.companion.ui.Aba
import dev.jarvis.companion.ui.alertasDe
import dev.jarvis.companion.ui.eventosDe
import dev.jarvis.companion.ui.itens
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * Widget "Hoje" (0.25): o próximo item do dia e o que vem depois. Fica à vista de qualquer um, então nunca mostra valor em dinheiro.
 * Redesenha a cada leitura do painel, na telemetria (15 min) e no mínimo a cada 30 min pelo Android.
 */
class WidgetHoje : AppWidgetProvider() {
    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) = desenhar(ctx, mgr, ids)

    companion object {
        fun ids(ctx: Context): IntArray = AppWidgetManager.getInstance(ctx).getAppWidgetIds(ComponentName(ctx, WidgetHoje::class.java))
        /** Pede ao Android para colocar o widget; o dono confirma na janela do sistema. */
        fun fixar(ctx: Context) {
            val m = AppWidgetManager.getInstance(ctx)
            val ok = try { m.isRequestPinAppWidgetSupported && m.requestPinAppWidget(ComponentName(ctx, WidgetHoje::class.java), null, null) } catch (e: Exception) { false }
            Config.evento(ctx, "widget: pedido para fixar " + if (ok) "aberto" else "recusado")
            if (!ok) android.widget.Toast.makeText(ctx, "O celular não deixou. Segure a tela inicial, Widgets, Jarvis, Hoje.", android.widget.Toast.LENGTH_LONG).show()
        }
        fun atualizar(ctx: Context) { try { val i = ids(ctx); if (i.isNotEmpty()) desenhar(ctx, AppWidgetManager.getInstance(ctx), i) } catch (e: Exception) { Config.evento(ctx, "widget: falhou (${e.javaClass.simpleName})") } }

        private fun desenhar(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
            val d = Painel.cache(ctx); val cal = Calendar.getInstance(); val data = Date()
            val agora = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
            val dia = SimpleDateFormat("dd/MM", Locale.US).format(data)
            val resto = if (d == null) emptyList() else LinhaDoTempo.doDia(eventosDe(d), alertasDe(d), dia, SimpleDateFormat("yyyy-MM-dd", Locale.US).format(data), cal.get(Calendar.DAY_OF_WEEK) - 1).filter { it.min >= agora }
            val prox = resto.firstOrNull { it.compromisso } ?: resto.firstOrNull()
            val contas = d?.optJSONObject("financas")?.optJSONArray("vencimentos").itens().count { it.optBoolean("hoje") || it.optBoolean("atrasada") }
            val depois = when {
                contas > 0 -> if (contas == 1) "Uma conta para resolver" else "$contas contas para resolver"
                else -> resto.firstOrNull { it != prox && it.min >= (prox?.min ?: 0) }?.let { "Depois, " + LinhaDoTempo.hora(it.min) + " " + it.titulo }
                    ?: d?.let { eventosDe(it).firstOrNull { e -> !e.inicio.startsWith(dia) } }?.let { "Em ${it.inicio.take(5)}: ${it.titulo}" } ?: ""
            }
            for (id in ids) {
                val v = RemoteViews(ctx.packageName, R.layout.widget_hoje)
                v.setTextViewText(R.id.wh_quando, SimpleDateFormat("EEE, d 'de' MMM", Locale("pt", "BR")).format(data).replace(".", "").replaceFirstChar { it.uppercase() })
                v.setTextViewText(R.id.wh_titulo, if (d == null) "Abra o Jarvis uma vez" else if (prox == null) "Nada mais hoje" else LinhaDoTempo.hora(prox.min) + "  " + prox.titulo)
                v.setTextViewText(R.id.wh_depois, depois)
                v.setOnClickPendingIntent(R.id.wh_raiz, PendingIntent.getActivity(ctx, 41, Intent(ctx, MainActivity::class.java).putExtra("aba", Aba.HOJE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
                v.setOnClickPendingIntent(R.id.wh_orbe, PendingIntent.getActivity(ctx, 42, Intent(ctx, ConversaActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
                mgr.updateAppWidget(id, v)
            }
        }
    }
}
