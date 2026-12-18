package expo.modules.kromawidgets

internal interface WireEnum {
  val wire: String
}

internal inline fun <reified T> wireValue(name: String): T? where T : Enum<T>, T : WireEnum =
  enumValues<T>().firstOrNull { it.wire == name }

internal enum class Axis(override val wire: String) : WireEnum { COLUMN("column"), ROW("row"), LAYER("layer") }

internal enum class Align(override val wire: String) : WireEnum {
  START("start"), CENTER("center"), END("end"), STRETCH("stretch")
}

internal enum class Justify(override val wire: String) : WireEnum {
  START("start"), CENTER("center"), END("end"), BETWEEN("between")
}

internal enum class TextAlignment(override val wire: String) : WireEnum { START("start"), CENTER("center"), END("end") }

internal enum class Fit(override val wire: String) : WireEnum { COVER("cover"), CONTAIN("contain") }

internal enum class Space(override val wire: String) : WireEnum {
  NONE("none"), XS("xs"), SM("sm"), MD("md"), LG("lg"), XL("xl")
}

internal enum class Radius(override val wire: String) : WireEnum {
  NONE("none"), SM("sm"), MD("md"), LG("lg"), XL("xl"), PILL("pill")
}

internal enum class TextRole(override val wire: String) : WireEnum {
  HEADING("heading"), TITLE("title"), SUBTITLE("subtitle"), DETAIL("detail")
}

internal enum class Family(override val wire: String) : WireEnum {
  SMALL("small"),
  MEDIUM("medium"),
  LARGE("large"),
  EXTRA_LARGE("extraLarge"),
  CIRCULAR("circular"),
  RECTANGULAR("rectangular"),
  INLINE("inline"),
}

internal sealed interface TextValue

internal sealed interface NumberValue

internal data class Bound(val path: String) : TextValue, NumberValue

internal data class LiteralText(val text: String) : TextValue

internal data class LiteralNumber(val number: Double) : NumberValue

internal data class StackLook(
  val gap: Space? = null,
  val padding: Space? = null,
  val align: Align? = null,
  val justify: Justify? = null,
  val fill: String? = null,
  val radius: Radius? = null,
  val grow: Boolean = false,
)

internal data class TextLook(
  val role: TextRole,
  val color: String? = null,
  val lines: Int? = null,
  val align: TextAlignment? = null,
)

internal data class ImageLook(
  val fit: Fit,
  val aspect: Double? = null,
  val width: Double? = null,
  val radius: Radius? = null,
  val scrim: Boolean = false,
  val grow: Boolean = false,
)

internal data class ProgressLook(val color: String? = null, val track: String? = null)

internal sealed interface WidgetNode

internal data class StackNode(val axis: Axis, val look: StackLook, val children: List<WidgetNode>) : WidgetNode

internal data class TextNode(val value: TextValue, val look: TextLook) : WidgetNode

internal data class ImageNode(val source: TextValue, val look: ImageLook) : WidgetNode

internal data class ProgressNode(val value: NumberValue, val look: ProgressLook) : WidgetNode

internal data class SpacerNode(val size: Space? = null) : WidgetNode, ResolvedNode

internal data class MarkNode(val size: Double) : WidgetNode, ResolvedNode

internal data class LinkNode(val href: TextValue, val child: WidgetNode) : WidgetNode

internal data class EachNode(val of: String, val limit: Int?, val child: WidgetNode) : WidgetNode

internal data class WhenNode(val test: String, val child: WidgetNode, val otherwise: WidgetNode?) : WidgetNode

internal data class FamilyTemplate(val href: TextValue?, val background: String?, val content: WidgetNode)

internal data class Gallery(val name: Map<String, String>, val description: Map<String, String>)

internal data class WidgetTemplate(val kind: String, val gallery: Gallery, val families: Map<Family, FamilyTemplate>)

internal data class TypeStyle(
  val size: Double,
  val weight: Int,
  val lineHeight: Double,
  val tracking: Double,
  val uppercase: Boolean,
)

internal data class ScrimStop(val at: Double, val alpha: Double)

internal data class Tokens(
  val colors: Map<String, String>,
  val space: Map<Space, Double>,
  val radius: Map<Radius, Double>,
  val type: Map<TextRole, TypeStyle>,
  val scrim: List<ScrimStop>,
)

internal data class TemplateBundle(val version: Int, val tokens: Tokens, val widgets: List<WidgetTemplate>)

internal data class WidgetData(val version: Int, val kind: String, val updatedAt: String, val data: Map<String, Any?>)

internal const val TEMPLATE_VERSION = 1
