package expo.modules.kromawidgets

import kotlin.math.roundToInt

private val HEX = Regex("^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$")
private val RGBA = Regex("^rgba\\(\\s*([\\d.]+)\\s*,\\s*([\\d.]+)\\s*,\\s*([\\d.]+)\\s*,\\s*([\\d.]+)\\s*\\)$")
private const val OPAQUE = 0xFF
private const val CHANNEL_MAX = 255.0

private fun argb(alpha: Int, red: Int, green: Int, blue: Int): Int =
  (alpha shl 24) or (red shl 16) or (green shl 8) or blue

private fun channel(text: String): Int? = text.toDoubleOrNull()?.coerceIn(0.0, CHANNEL_MAX)?.roundToInt()

private fun parseHex(match: MatchResult): Int {
  val rgb = match.groupValues[1].toInt(16)
  val alpha = match.groupValues[2].ifEmpty { "ff" }.toInt(16)
  return (alpha shl 24) or rgb
}

private fun parseRgba(match: MatchResult): Int? {
  val (red, green, blue) = match.groupValues.subList(1, 4).map { channel(it) ?: return null }
  val alpha = match.groupValues[4].toDoubleOrNull()?.coerceIn(0.0, 1.0) ?: return null
  return argb((alpha * OPAQUE).roundToInt(), red, green, blue)
}

internal fun parseColor(text: String): Int? {
  val value = text.trim()
  HEX.matchEntire(value)?.let { return parseHex(it) }
  return RGBA.matchEntire(value)?.let(::parseRgba)
}
