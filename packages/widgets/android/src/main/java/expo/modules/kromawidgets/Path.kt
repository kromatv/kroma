package expo.modules.kromawidgets

import java.math.BigDecimal
import kotlin.math.abs

internal data class Item(val value: Any?)

internal data class Scope(val root: Any?, val item: Item? = null)

private val INDEX = Regex("^\\d+$")
private const val PLAIN_BELOW = 1e21
private const val PLAIN_EXPONENT_FLOOR = -6

private fun step(value: Any?, key: String): Any? =
  when (value) {
    is List<*> -> if (INDEX.matches(key)) key.toIntOrNull()?.let(value::getOrNull) else null
    is Map<*, *> -> value[key]
    else -> null
  }

internal fun read(path: String, scope: Scope): Any? {
  val item = scope.item
  val start = if (path.startsWith("/") || item == null) scope.root else item.value
  return path.removePrefix("/").split('.').filter { it.isNotEmpty() }.fold(start, ::step)
}

internal fun truthy(value: Any?): Boolean =
  when (value) {
    is List<*> -> value.isNotEmpty()
    is String -> value.isNotEmpty()
    is Double -> value != 0.0 && !value.isNaN()
    is Boolean -> value
    else -> value != null
  }

internal fun text(value: TextValue, scope: Scope): String =
  when (value) {
    is LiteralText -> value.text
    is Bound ->
      when (val found = read(value.path, scope)) {
        is String -> found
        is Double -> jsNumber(found)
        else -> ""
      }
  }

internal fun fraction(value: NumberValue, scope: Scope): Double {
  val found =
    when (value) {
      is LiteralNumber -> value.number
      is Bound -> read(value.path, scope)
    }
  return if (found is Double && !found.isNaN()) found.coerceIn(0.0, 1.0) else 0.0
}

internal fun list(path: String, scope: Scope): List<Any?> = (read(path, scope) as? List<*>)?.toList() ?: emptyList()

internal fun jsNumber(value: Double): String {
  if (value.isNaN() || value.isInfinite()) {
    return if (value.isNaN()) "NaN" else if (value > 0) "Infinity" else "-Infinity"
  }
  if (value == 0.0) {
    return "0"
  }
  val decimal = BigDecimal(value.toString())
  val exponent = decimal.precision() - decimal.scale() - 1
  if (exponent >= PLAIN_EXPONENT_FLOOR && abs(value) < PLAIN_BELOW) {
    return decimal.stripTrailingZeros().toPlainString()
  }
  val digits = decimal.unscaledValue().abs().toString().trimEnd('0')
  val mantissa = if (digits.length > 1) "${digits[0]}.${digits.substring(1)}" else digits
  val sign = if (value < 0) "-" else ""
  return "$sign${mantissa}e${if (exponent >= 0) "+" else "-"}${abs(exponent)}"
}
