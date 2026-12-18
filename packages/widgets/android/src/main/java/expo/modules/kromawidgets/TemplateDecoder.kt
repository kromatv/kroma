package expo.modules.kromawidgets

import org.json.JSONObject

private val KIND = Regex("^[a-z][a-z0-9-]*$")
private val DATETIME = Regex("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(:\\d{2}(\\.\\d+)?)?(Z|[+-]\\d{2}(:?\\d{2})?)$")

internal fun isKind(kind: String): Boolean = KIND.matches(kind)

internal fun decodeBundle(json: String): TemplateBundle {
  val bundle = JSONObject(json)
  return TemplateBundle(
    version = version(bundle),
    tokens = decodeTokens(bundle.objectAt("tokens")),
    widgets = bundle.objectsAt("widgets").map(::decodeWidget),
  )
}

internal fun decodeWidgetData(json: String): WidgetData {
  val file = JSONObject(json)
  val updatedAt = file.text("updatedAt").takeIf(DATETIME::matches) ?: invalid("updatedAt is not a datetime")
  return WidgetData(
    version = version(file),
    kind = file.text("kind"),
    updatedAt = updatedAt,
    data = plainObject(file.objectAt("data")),
  )
}

internal fun decodeFamily(json: JSONObject): FamilyTemplate =
  FamilyTemplate(
    href = if (json.has("href")) textValue(json, "href") else null,
    background = json.nameOrNull("background"),
    content = decodeNode(json.objectAt("content")),
  )

internal fun decodeNode(json: JSONObject): WidgetNode =
  when (val type = json.text("type")) {
    "stack" -> StackNode(json.wire("axis"), stackLook(json), json.objectsAt("children").map(::decodeNode))
    "text" -> TextNode(textValue(json, "value"), textLook(json))
    "image" -> ImageNode(textValue(json, "source"), imageLook(json))
    "progress" -> ProgressNode(numberValue(json), ProgressLook(json.nameOrNull("color"), json.nameOrNull("track")))
    "spacer" -> SpacerNode(json.wireOrNull<Space>("size"))
    "mark" -> MarkNode(json.positive("size"))
    "link" -> LinkNode(textValue(json, "href"), decodeNode(json.objectAt("child")))
    "each" -> EachNode(json.name("of"), json.positiveIntOrNull("limit"), decodeNode(json.objectAt("child")))
    "when" -> whenNode(json)
    else -> invalid("$type is not a node")
  }

private fun whenNode(json: JSONObject): WhenNode =
  WhenNode(json.name("test"), decodeNode(json.objectAt("child")), json.objectOrNull("otherwise")?.let(::decodeNode))

private fun version(json: JSONObject): Int =
  json.int("version").takeIf { it == TEMPLATE_VERSION } ?: invalid("version ${json.opt("version")} is unknown")

private fun stackLook(json: JSONObject) =
  StackLook(
    gap = json.wireOrNull("gap"),
    padding = json.wireOrNull("padding"),
    align = json.wireOrNull("align"),
    justify = json.wireOrNull("justify"),
    fill = json.nameOrNull("fill"),
    radius = json.wireOrNull("radius"),
    grow = json.flag("grow"),
  )

private fun textLook(json: JSONObject) =
  TextLook(
    role = json.wire("role"),
    color = json.nameOrNull("color"),
    lines = json.positiveIntOrNull("lines"),
    align = json.wireOrNull("align"),
  )

private fun imageLook(json: JSONObject) =
  ImageLook(
    fit = json.wire("fit"),
    aspect = json.positiveOrNull("aspect"),
    width = json.positiveOrNull("width"),
    radius = json.wireOrNull("radius"),
    scrim = json.flag("scrim"),
    grow = json.flag("grow"),
  )

private fun binding(json: JSONObject?, key: String): Bound =
  json?.let { Bound(it.name("bind")) } ?: invalid("$key is neither a value nor a binding")

private fun textValue(json: JSONObject, key: String): TextValue =
  when (val value = json.opt(key)) {
    is String -> LiteralText(value)
    else -> binding(value as? JSONObject, key)
  }

private fun numberValue(json: JSONObject): NumberValue =
  when (val value = json.opt("value")) {
    is Number -> LiteralNumber(value.toDouble())
    else -> binding(value as? JSONObject, "value")
  }

private fun decodeWidget(json: JSONObject): WidgetTemplate {
  val families = json.objectAt("families")
  return WidgetTemplate(
    kind = json.text("kind").takeIf(::isKind) ?: invalid("${json.opt("kind")} is not a kind"),
    gallery = json.objectAt("gallery").let { Gallery(it.objectAt("name").texts(), it.objectAt("description").texts()) },
    families = families.keys().asSequence().associate { key ->
      (wireValue<Family>(key) ?: invalid("$key is not a family")) to decodeFamily(families.objectAt(key))
    },
  )
}

private fun decodeTokens(json: JSONObject): Tokens {
  val space = json.objectAt("space")
  val radius = json.objectAt("radius")
  val type = json.objectAt("type")
  return Tokens(
    colors = json.objectAt("colors").texts(),
    space = Space.entries.associateWith { space.length(it.wire) },
    radius = Radius.entries.associateWith { radius.length(it.wire) },
    type = TextRole.entries.associateWith { decodeTypeStyle(type.objectAt(it.wire)) },
    scrim = json.objectsAt("scrim").map(::decodeScrimStop).takeIf { it.size >= 2 } ?: invalid("scrim has fewer than two stops"),
  )
}

private fun decodeScrimStop(json: JSONObject): ScrimStop =
  ScrimStop(json.fraction("at"), json.fraction("alpha"))

private fun JSONObject.fraction(key: String): Double =
  number(key).takeIf { it in 0.0..1.0 } ?: invalid("$key is not between 0 and 1")

private fun JSONObject.length(key: String): Double =
  number(key).takeIf { it >= 0 } ?: invalid("$key is negative")

private fun decodeTypeStyle(json: JSONObject): TypeStyle {
  val uppercase = json.opt("uppercase") as? Boolean ?: invalid("uppercase is not a boolean")
  return TypeStyle(
    size = json.positive("size"),
    weight = json.int("weight").takeIf { it in 100..900 } ?: invalid("weight is out of range"),
    lineHeight = json.positive("lineHeight"),
    tracking = json.number("tracking"),
    uppercase = uppercase,
  )
}
