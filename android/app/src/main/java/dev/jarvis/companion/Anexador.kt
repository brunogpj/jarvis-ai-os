package dev.jarvis.companion

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.ComponentActivity
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts

/** Os quatro caminhos do "+" (câmera, fotos e vídeos, áudio, arquivos), iguais no Chat e no Ao vivo. Criar no onCreate da Activity. */
class Anexador(private val act: ComponentActivity) {
    private var entregar: ((List<Anexo>, List<String>) -> Unit)? = null
    private var foto: Uri? = null

    private val midia = act.registerForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(Anexos.MAX)) { ler(it) }
    private val docs = act.registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { ler(it) }
    private val camera = act.registerForActivityResult(ActivityResultContracts.TakePicture()) { ok -> ler(if (ok) listOfNotNull(foto) else emptyList()) }
    private val permissao = act.registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> if (ok) tirarFoto() else fim(emptyList(), listOf("A câmera não foi liberada para o app.")) }

    /** `pronto` é chamado uma vez, na thread principal: os anexos lidos e as frases do que não deu. Cancelar devolve as duas listas vazias. */
    fun escolher(tipo: String, pronto: (List<Anexo>, List<String>) -> Unit) {
        entregar?.invoke(emptyList(), emptyList())
        entregar = pronto
        try {
            when (tipo) {
                "camera" -> if (act.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) tirarFoto() else permissao.launch(Manifest.permission.CAMERA)
                "midia" -> midia.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo))
                "audio" -> docs.launch(arrayOf("audio/*", "application/ogg"))
                else -> docs.launch(arrayOf("*/*"))
            }
        } catch (e: Exception) { fim(emptyList(), listOf("O celular não abriu o seletor.")) }
    }

    private fun tirarFoto() { val u = Anexos.novaFoto(act); foto = u; try { camera.launch(u) } catch (e: Exception) { fim(emptyList(), listOf("Não consegui abrir a câmera.")) } }

    private fun ler(uris: List<Uri>) {
        if (uris.isEmpty()) { fim(emptyList(), emptyList()); return }
        Thread {
            val r = uris.take(Anexos.MAX).map { Anexos.ler(act.applicationContext, it) }
            act.runOnUiThread { fim(r.mapNotNull { it.anexo }, r.mapNotNull { it.erro } + if (uris.size > Anexos.MAX) listOf("São até ${Anexos.MAX} anexos por mensagem; peguei os primeiros.") else emptyList()) }
        }.start()
    }

    private fun fim(a: List<Anexo>, erros: List<String>) { val e = entregar; entregar = null; e?.invoke(a, erros) }
}
