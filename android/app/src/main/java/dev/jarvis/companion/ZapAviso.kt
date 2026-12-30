package dev.jarvis.companion

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.provider.DocumentsContract
import java.util.Calendar
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * Aviso de mensagem nova nas conversas liberadas (0.22). No teste de 22/12 chegou um áudio e o Jarvis ficou calado: ele só respondia quando perguntado.
 * O aviso não gasta nada nem sai do celular; a conversa só vai ao Jarvis quando o dono toca em "Resumir".
 */
object ZapAviso {
    private const val CANAL = "whatsapp2"      // o Android não deixa subir a importância de um canal já criado
    private val falou = ConcurrentHashMap<String, Long>()
    private val soAviso: MutableSet<Int> = ConcurrentHashMap.newKeySet()      // ainda sem resumo: some quando ele lê no WhatsApp
    private val exec = Executors.newSingleThreadExecutor()

    fun emVoz(ctx: Context) = Config.estado(ctx).getBoolean("zap_voz", true)
    fun emVoz(ctx: Context, sim: Boolean) = Config.estado(ctx).edit().putBoolean("zap_voz", sim).apply()

    private fun nid(nome: String) = 8000 + (nome.hashCode() and 0x3FF)
    private fun nm(ctx: Context) = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    private fun publicar(ctx: Context, nome: String, texto: String, vararg botoes: Pair<String, String>, extra: String = "") {
        // desce no topo da tela com os botões à mostra (recolhido na gaveta, eles ficavam atrás da seta); sem som: o WhatsApp já tocou o dele
        nm(ctx).createNotificationChannel(NotificationChannel(CANAL, "WhatsApp pelo Jarvis", NotificationManager.IMPORTANCE_HIGH).apply { setSound(null, null); lockscreenVisibility = Notification.VISIBILITY_PRIVATE })
        nm(ctx).deleteNotificationChannel("whatsapp")
        val id = nid(nome)
        val b = Notification.Builder(ctx, CANAL).setSmallIcon(android.R.drawable.ic_dialog_email).setContentTitle("WhatsApp · $nome").setContentText(texto.take(300))
            .setStyle(Notification.BigTextStyle().bigText(texto.take(1500))).setAutoCancel(true).setOnlyAlertOnce(texto.endsWith("…")).setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(PendingIntent.getActivity(ctx, id, Intent(ctx, MainActivity::class.java).putExtra("aba", dev.jarvis.companion.ui.Aba.CHAT).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        botoes.forEachIndexed { k, (rotulo, op) ->
            val i = Intent(ctx, AcaoZap::class.java).putExtra("nome", nome).putExtra("op", op).putExtra("texto", extra)
            b.addAction(Notification.Action.Builder(null, rotulo, PendingIntent.getBroadcast(ctx, id * 4 + k, i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)).build())
        }
        nm(ctx).notify(id, b.build())
    }

    fun chegou(ctx: Context, nome: String, grupo: Boolean, textos: List<String>) {
        if (textos.isEmpty()) return
        val audios = textos.count { ZapFrases.ehAudio(it) }
        val oque = when { audios == 0 -> if (textos.size == 1) "uma mensagem" else "${textos.size} mensagens"; audios == textos.size -> if (audios == 1) "um áudio" else "$audios áudios"; else -> "${textos.size} mensagens, com áudio" }
        soAviso.add(nid(nome))
        publicar(ctx, nome, (if (grupo) "Chegou $oque no grupo." else "$nome mandou $oque.") + "\nToque em Resumir para eu ler" + (if (audios > 0) " e ouvir" else "") + " e sugerir uma resposta.", "Resumir" to "resumir")
        Config.evento(ctx, "whatsapp: aviso mostrado (${textos.size} nova(s), $audios áudio(s))")
        if (!grupo && podeFalar(ctx, nome)) { falou[nome] = System.currentTimeMillis(); falarDepois(ctx, ZapFrases.falado(nome).replaceFirstChar { it.uppercase() } + " mandou $oque no WhatsApp.") }
    }

    /** Conversa ainda não liberada: só o nome, sem abrir o texto. Grupo é oferecido uma vez só, para não virar barulho. */
    fun oferecer(ctx: Context, nome: String, grupo: Boolean) {
        if (grupo) { val e = Config.estado(ctx); val ja = e.getStringSet("zap_oferecidos", emptySet())!!; if (nome in ja) return; e.edit().putStringSet("zap_oferecidos", ja + nome).apply() }
        soAviso.add(nid(nome))
        publicar(ctx, nome, (if (grupo) "Chegou mensagem no grupo." else "Chegou mensagem de $nome.") + "\nEu ainda não leio esta conversa. Quer liberar?", "Liberar e resumir" to "liberar", "Não avisar" to "calar")
        Config.evento(ctx, "whatsapp: aviso mostrado (conversa não liberada)")
        if (!grupo && podeFalar(ctx, nome)) { falou[nome] = System.currentTimeMillis(); falarDepois(ctx, ZapFrases.falado(nome).replaceFirstChar { it.uppercase() } + " mandou mensagem no WhatsApp.") }
    }

    /** A notificação "Jarvis falando" sobe por cima do aviso: dá 5 s para ele ver os botões antes. */
    private fun falarDepois(ctx: Context, frase: String) { android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ UltimaFala.repetir(ctx, frase) }, 5000) }

    /** Só o nome e o tipo, nunca o conteúdo: pode haver gente por perto. */
    private fun podeFalar(ctx: Context, nome: String): Boolean {
        if (!emVoz(ctx) || System.currentTimeMillis() - (falou[nome] ?: 0) < 120_000) return false
        val min = Calendar.getInstance().let { it.get(Calendar.HOUR_OF_DAY) * 60 + it.get(Calendar.MINUTE) }
        val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        return min in 420 until 1350 && am.ringerMode == AudioManager.RINGER_MODE_NORMAL && am.mode == AudioManager.MODE_NORMAL
    }

    fun lida(ctx: Context, nome: String) { Config.evento(ctx, "whatsapp: conversa lida no WhatsApp"); if (soAviso.remove(nid(nome))) nm(ctx).cancel(nid(nome)) }

    /** Toque num botão. Só enfileira: o receptor não pode esperar o servidor (ANR de 11/11). */
    fun toque(ctx: Context, nome: String, op: String, texto: String) {
        soAviso.remove(nid(nome))
        if (op == "cancelar") { nm(ctx).cancel(nid(nome)); return }
        if (op == "calar") { nm(ctx).cancel(nid(nome)); Zap.calar(ctx, nome); return }
        if (op == "confirmar") {
            // O toque fecha a gaveta e a pergunta só se atualizava lá dentro, sem ninguém ver (23/12): sai e volta, para descer no topo da tela.
            nm(ctx).cancel(nid(nome)); soAviso.add(nid(nome))      // se ele abrir a conversa no WhatsApp, a pergunta some
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ publicar(ctx, nome, "Enviar para $nome?\n\n\"$texto\"", "Enviar" to "enviar", "Cancelar" to "cancelar", extra = texto) }, 900)
            Config.evento(ctx, "whatsapp: envio aguardando o toque em Enviar"); return
        }
        publicar(ctx, nome, if (op == "enviar") "Enviando…" else "Lendo a conversa…")
        exec.execute {
            try {
                if (op == "enviar") { publicar(ctx, nome, Zap.responder(ctx, nome, texto)); return@execute }
                if (op == "liberar") {
                    Zap.permitir(ctx, nome, true); NotificacaoService.instancia?.lerAbertasJa()
                    if (!Zap.temMensagens(ctx, nome)) { publicar(ctx, nome, "Conversa liberada. A mensagem já saiu das notificações; aviso e leio a partir da próxima."); return@execute }
                }
                val r = Zap.resumir(ctx, nome, System.currentTimeMillis().toString(), cartoes = true, economico = false)
                val c = Zap.cartao(r.texto)
                if (r.real) { Historico.add(ctx, true, "Resume a conversa de $nome no WhatsApp"); Historico.add(ctx, false, r.texto) }
                when {
                    !r.real -> publicar(ctx, nome, r.texto.ifBlank { "Não consegui falar com o Jarvis." }, "Tentar de novo" to "resumir")
                    c != null && c.resposta.isNotBlank() -> publicar(ctx, nome, Zap.falavel(r.texto) + if (c.acoes.isEmpty()) "" else "\n\nToque para ver agenda e tarefas no Chat.", "Usar sugestão" to "confirmar", extra = c.resposta)
                    else -> publicar(ctx, nome, Zap.falavel(r.texto))
                }
            } catch (e: Exception) {
                Config.evento(ctx, "whatsapp: botão falhou (${e.javaClass.simpleName})")
                publicar(ctx, nome, "Não consegui agora.", "Tentar de novo" to "resumir")
            }
        }
    }
}

/** Não exportado: só as notificações do próprio app chegam aqui. */
class AcaoZap : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        ZapAviso.toque(ctx.applicationContext, i.getStringExtra("nome") ?: return, i.getStringExtra("op") ?: return, i.getStringExtra("texto").orEmpty())
    }
}

/**
 * Áudio da conversa: a notificação só diz "Mensagem de voz (0:05)". Com a pasta de mensagens de voz liberada pelo dono no seletor do Android (só ela),
 * o app acha o arquivo pela hora E pela duração. Se restar dúvida não usa nenhum: a pasta tem áudios de todas as conversas.
 */
object ZapAudio {
    private const val PASTA = "WhatsApp Voice Notes"
    fun inicial(): Uri = DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Android/media/com.whatsapp/WhatsApp/Media/$PASTA")

    fun liberada(ctx: Context): Uri? = ctx.contentResolver.persistedUriPermissions.firstOrNull { it.isReadPermission && certa(it.uri) }?.uri
    private fun certa(u: Uri) = try { DocumentsContract.getTreeDocumentId(u).endsWith("/$PASTA") } catch (_: Exception) { false }

    /** null = ok; senão, o motivo. */
    fun liberar(ctx: Context, u: Uri): String? {
        if (!certa(u)) return "Escolha a pasta \"$PASTA\"."
        ctx.contentResolver.takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        Config.evento(ctx, "whatsapp: pasta de áudios liberada")
        return null
    }
    fun retirar(ctx: Context) { liberada(ctx)?.let { ctx.contentResolver.releasePersistableUriPermission(it, Intent.FLAG_GRANT_READ_URI_PERMISSION) } }

    private class Arq(val uri: Uri, val nome: String, val em: Long, val pasta: Boolean)
    private fun filhos(ctx: Context, tree: Uri, doc: String): List<Arq> {
        val l = ArrayList<Arq>()
        ctx.contentResolver.query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, doc), arrayOf("document_id", "_display_name", "last_modified", "mime_type"), null, null, null)?.use {
            while (it.moveToNext()) l.add(Arq(DocumentsContract.buildDocumentUriUsingTree(tree, it.getString(0)), it.getString(1), it.getLong(2), it.getString(3) == DocumentsContract.Document.MIME_TYPE_DIR))
        }
        return l
    }

    /** Arquivo da mensagem de voz recebida em `ts` com a duração do texto da notificação; null se não achou ou ficou ambíguo. */
    fun achar(ctx: Context, ts: Long, texto: String): Anexo? {
        val tree = liberada(ctx) ?: return null
        return try {
            val perto = filhos(ctx, tree, DocumentsContract.getTreeDocumentId(tree)).filter { it.pasta }.sortedByDescending { it.nome }.take(2)
                .flatMap { filhos(ctx, tree, DocumentsContract.getDocumentId(it.uri)) }.filter { !it.pasta && it.em in (ts - 10_000)..(ts + 900_000) }.take(30)
            val seg = ZapFrases.segundos(texto)
            val bons = if (seg == null) perto else perto.filter { a -> kotlin.math.abs((duracao(ctx, a.uri) ?: -99) - seg) <= 1 }
            if (bons.size == 1) Anexos.ler(ctx, bons[0].uri).anexo else null
        } catch (e: Exception) { Config.evento(ctx, "whatsapp: áudio não lido (${e.javaClass.simpleName})"); null }
    }
    private fun duracao(ctx: Context, u: Uri): Int? {
        val r = MediaMetadataRetriever()
        return try { r.setDataSource(ctx, u); r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLong()?.let { ((it + 500) / 1000).toInt() } } catch (_: Exception) { null } finally { try { r.release() } catch (_: Exception) {} }
    }
}
