package expo.modules.kromawidgets

import android.graphics.Bitmap
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.text.FontWeight
import androidx.glance.text.TextAlign
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider

private const val SCRIM_STEPS = 100
private const val MEDIUM_FROM = 500
private const val BOLD_FROM = 650

private val ROLE_INK =
  mapOf(
    TextRole.HEADING to "textMuted",
    TextRole.TITLE to "text",
    TextRole.SUBTITLE to "textMuted",
    TextRole.DETAIL to "textDim",
  )

internal val LocalWidgetTheme = staticCompositionLocalOf<WidgetTheme> { error("no widget theme") }

internal class WidgetTheme(private val tokens: Tokens) {
  val background: Color = color("bg") ?: Color.Black

  val scrim: Bitmap by lazy { scrimBitmap(background, tokens.scrim) }

  fun color(name: String?): Color? = name?.let(tokens.colors::get)?.let(::parseColor)?.let(::Color)

  fun space(name: Space?): Dp = (name?.let(tokens.space::get) ?: 0.0).toFloat().dp

  fun radius(name: Radius?): Dp = (name?.let(tokens.radius::get) ?: 0.0).toFloat().dp

  fun type(role: TextRole): TypeStyle = tokens.type.getValue(role)

  fun textStyle(look: TextLook): TextStyle {
    val type = type(look.role)
    val ink = color(look.color) ?: color(ROLE_INK[look.role]) ?: color("text") ?: Color.White
    return TextStyle(
      color = ColorProvider(ink),
      fontSize = type.size.toFloat().sp,
      fontWeight = fontWeight(type.weight),
      textAlign = textAlign(look.align),
    )
  }

  fun progressColor(name: String?): ColorProvider =
    ColorProvider(color(name) ?: color("accent") ?: Color.White)

  fun trackColor(name: String?): ColorProvider =
    ColorProvider(color(name) ?: color("borderStrong") ?: Color.Transparent)
}

private fun fontWeight(weight: Int): FontWeight =
  when {
    weight >= BOLD_FROM -> FontWeight.Bold
    weight >= MEDIUM_FROM -> FontWeight.Medium
    else -> FontWeight.Normal
  }

private fun textAlign(align: TextAlignment?): TextAlign =
  when (align) {
    TextAlignment.CENTER -> TextAlign.Center
    TextAlignment.END -> TextAlign.End
    else -> TextAlign.Start
  }

internal fun scrimAlpha(stops: List<ScrimStop>, fromBottom: Double): Double {
  val sorted = stops.sortedBy { it.at }
  val above = sorted.firstOrNull { it.at >= fromBottom } ?: return sorted.last().alpha
  val below = sorted.lastOrNull { it.at < fromBottom } ?: return above.alpha
  val ratio = (fromBottom - below.at) / (above.at - below.at)
  return below.alpha + (above.alpha - below.alpha) * ratio
}

private fun scrimBitmap(background: Color, stops: List<ScrimStop>): Bitmap {
  val pixels =
    IntArray(SCRIM_STEPS) { row ->
      val fromBottom = 1.0 - row.toDouble() / (SCRIM_STEPS - 1)
      background.copy(alpha = background.alpha * scrimAlpha(stops, fromBottom).toFloat()).toArgb()
    }
  return Bitmap.createBitmap(pixels, 1, SCRIM_STEPS, Bitmap.Config.ARGB_8888)
}
