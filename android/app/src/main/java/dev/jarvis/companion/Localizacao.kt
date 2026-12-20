package dev.jarvis.companion

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Geocoder
import android.location.Location
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.Tasks
import java.util.Locale
import java.util.concurrent.TimeUnit

/**
 * Posição atual do aparelho, SÓ quando o pedido precisa dela (20/12: "onde que eu estou agora" e "a rota do local onde eu
 * estou" ficaram sem resposta, porque o app nunca mandava a posição). Vai ao servidor só nas frases de [precisa]; nenhuma outra conversa leva GPS.
 * Chamar fora da thread principal (espera o GPS por até [ESPERA_MS]).
 */
object Localizacao {
    private const val ESPERA_MS = 5000L
    private val RE = Regex(
        "\\bonde\\s+(?:que\\s+)?(?:[eé]\\s+que\\s+)?(?:eu\\s+)?(?:estou|est[aá]|t[oô])\\b|minha\\s+localiza|\\bdaqui\\b|perto\\s+de\\s+mim|aqui\\s+perto|" +
            "por\\s+aqui|que\\s+lugar\\s+[eé]|onde\\s+fica\\s+aqui|mais\\s+pr[oó]xim|perto\\s+daqui",
        RegexOption.IGNORE_CASE
    )

    fun precisa(frase: String): Boolean = RE.containsMatchIn(frase)

    fun permitida(ctx: Context): Boolean =
        ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    /** Leitura fresca do GPS; sem ela em [ESPERA_MS], a última conhecida de até 10 minutos. null = sem permissão ou sem posição. */
    fun atual(ctx: Context): Location? {
        if (!permitida(ctx)) return null
        val cli = LocationServices.getFusedLocationProviderClient(ctx)
        return try {
            Tasks.await(cli.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, null), ESPERA_MS, TimeUnit.MILLISECONDS)
        } catch (e: Exception) {
            null
        } ?: try {
            Tasks.await(cli.lastLocation, 2000, TimeUnit.MILLISECONDS)?.takeIf { System.currentTimeMillis() - it.time < 10 * 60_000L }
        } catch (e: Exception) {
            null
        }
    }

    /** Endereço pelo geocodificador do próprio Android (sem servidor). Vazio se não houver. */
    @Suppress("DEPRECATION")
    fun endereco(ctx: Context, l: Location): String = try {
        Geocoder(ctx, Locale("pt", "BR")).getFromLocation(l.latitude, l.longitude, 1)?.firstOrNull()?.getAddressLine(0) ?: ""
    } catch (e: Exception) {
        ""
    }
}
