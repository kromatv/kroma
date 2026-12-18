package expo.modules.kromawidgets

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.floor

internal class TemplateError(message: String) : Exception(message)

internal fun invalid(what: String): Nothing = throw TemplateError(what)

internal fun plainObject(json: JSONObject): Map<String, Any?> =
  json.keys().asSequence().associateWith { plain(json.opt(it)) }

internal fun plain(value: Any?): Any? =
  when (value) {
    is JSONObject -> plainObject(value)
    is JSONArray -> (0 until value.length()).map { plain(value.opt(it)) }
    is Number -> value.toDouble()
    is String, is Boolean -> value
    else -> null
  }

internal fun JSONObject.text(key: String): String = opt(key) as? String ?: invalid("$key is not a string")

internal fun JSONObject.textOrNull(key: String): String? = if (has(key)) text(key) else null

internal fun JSONObject.name(key: String): String = text(key).ifEmpty { invalid("$key is empty") }

internal fun JSONObject.nameOrNull(key: String): String? = if (has(key)) name(key) else null

internal fun JSONObject.number(key: String): Double =
  (opt(key) as? Number)?.toDouble() ?: invalid("$key is not a number")

internal fun JSONObject.positive(key: String): Double =
  number(key).takeIf { it > 0 } ?: invalid("$key is not positive")

internal fun JSONObject.positiveOrNull(key: String): Double? = if (has(key)) positive(key) else null

internal fun JSONObject.int(key: String): Int {
  val value = number(key)
  if (value != floor(value) || value > Int.MAX_VALUE || value < Int.MIN_VALUE) {
    invalid("$key is not an integer")
  }
  return value.toInt()
}

internal fun JSONObject.positiveIntOrNull(key: String): Int? =
  if (has(key)) int(key).takeIf { it > 0 } ?: invalid("$key is not positive") else null

internal fun JSONObject.flag(key: String): Boolean =
  when {
    !has(key) -> false
    opt(key) == true -> true
    else -> invalid("$key can only be true")
  }

internal fun JSONObject.objectAt(key: String): JSONObject = optJSONObject(key) ?: invalid("$key is not an object")

internal fun JSONObject.objectOrNull(key: String): JSONObject? = if (has(key)) objectAt(key) else null

internal fun JSONObject.objectsAt(key: String): List<JSONObject> {
  val list = optJSONArray(key) ?: invalid("$key is not a list")
  return (0 until list.length()).map { list.optJSONObject(it) ?: invalid("$key holds a non-object") }
}

internal fun JSONObject.texts(): Map<String, String> =
  keys().asSequence().associateWith { text(it) }

internal inline fun <reified T> JSONObject.wire(key: String): T where T : Enum<T>, T : WireEnum =
  wireValue<T>(text(key)) ?: invalid("$key is not a known ${T::class.java.simpleName}")

internal inline fun <reified T> JSONObject.wireOrNull(key: String): T? where T : Enum<T>, T : WireEnum =
  if (has(key)) wire<T>(key) else null
