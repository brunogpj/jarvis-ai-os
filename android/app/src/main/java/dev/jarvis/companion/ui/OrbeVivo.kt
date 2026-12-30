package dev.jarvis.companion.ui

import android.graphics.RuntimeShader
import android.os.Build
import android.provider.Settings
import androidx.annotation.RequiresApi
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext

/** O orbe vivo só existe no Android 13 ou mais novo e com as animações do aparelho ligadas; nos outros casos fica o orbe desenhado de antes. */
@Composable
fun temOrbeVivo(): Boolean {
    val ctx = LocalContext.current
    return remember { Build.VERSION.SDK_INT >= 33 && Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f }
}

/* A esfera é um contorno que ondula: quanto mais alta a voz, maiores as ondas e o brilho. O anel fino e o miolo claro são os da marca. */
private const val ORBE = """
uniform float2 tam; uniform float t; uniform float nivel; uniform float giro; layout(color) uniform half4 cor;
float ruido(float2 p) { return sin(p.x) * sin(p.y); }
half4 main(float2 f) {
  float2 p = (f - 0.5 * tam) / (0.5 * tam.x);
  float r = length(p), a = atan(p.y, p.x);
  float onda = sin(a * 3.0 + t * 1.7) * 0.45 + sin(a * 5.0 - t * 2.3) * 0.30 + sin(a * 2.0 - t * 1.1) * 0.25;
  float raio = 0.46 + 0.10 * nivel + (0.012 + 0.075 * nivel) * onda;
  float dentro = 1.0 - smoothstep(raio - 0.012, raio + 0.012, r);
  float2 q = p * 4.2; float2 v = float2(ruido(q + float2(t * 0.6, -t * 0.4)), ruido(q.yx * 1.3 - float2(t * 0.5, t * 0.3)));
  float seda = 0.5 + 0.5 * sin((p.x + v.x * 0.45) * 5.0 + (p.y + v.y * 0.45) * 3.5 + t * (0.8 + giro));
  float borda = smoothstep(raio * 0.35, raio, r);
  float3 base = float3(cor.rgb);
  float3 c = mix(base * 0.16, base * 0.85, seda * (0.35 + 0.65 * borda));
  c += base * pow(borda, 5.0) * (0.55 + 0.6 * nivel);
  float anel = 1.0 - smoothstep(0.0, 0.012, abs(r - 0.20 - 0.03 * nivel)); float miolo = 1.0 - smoothstep(0.055 + 0.03 * nivel, 0.085 + 0.03 * nivel, r);
  c = mix(c, float3(0.93, 1.0, 1.0), max(anel * 0.55, miolo));
  float halo = (1.0 - dentro) * exp(-(r - raio) * (7.5 - 3.0 * nivel)) * (0.34 + 0.45 * nivel) * (1.0 - smoothstep(0.78, 1.0, r));
  float alfa = clamp(dentro + halo, 0.0, 1.0);
  return half4(half3(clamp(c * dentro + base * halo, 0.0, 1.0)), alfa);
}
"""

@RequiresApi(33)
@Composable
fun OrbeVivo(cor: Color, nivel: Float, girando: Boolean, modifier: Modifier = Modifier) {
    val sh = remember { RuntimeShader(ORBE) }
    val pincel = remember { ShaderBrush(sh) }
    val seg by produceState(0f) { val ini = withFrameNanos { it }; while (true) withFrameNanos { value = (it - ini) / 1_000_000_000f } }
    val suave = remember { mutableFloatStateOf(0f) }
    Canvas(modifier) {
        val alvo = nivel.coerceIn(0f, 1f); val antes = suave.floatValue
        val n = antes + (alvo - antes) * (if (alvo > antes) 0.35f else 0.10f)    // sobe rápido com a voz, desce devagar
        suave.floatValue = n
        sh.setFloatUniform("tam", size.width, size.height); sh.setFloatUniform("t", seg); sh.setFloatUniform("nivel", n)
        sh.setFloatUniform("giro", if (girando) 2.4f else 0f); sh.setColorUniform("cor", cor.toArgb())
        drawRect(pincel)
    }
}
