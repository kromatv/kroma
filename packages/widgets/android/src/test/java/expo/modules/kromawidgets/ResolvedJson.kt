package expo.modules.kromawidgets

private fun MutableMap<String, Any?>.putPresent(key: String, value: Any?) {
  when (value) {
    null, false -> Unit
    is WireEnum -> put(key, value.wire)
    is Int -> put(key, value.toDouble())
    else -> put(key, value)
  }
}

private fun stackJson(node: ResolvedStack): Map<String, Any?> =
  mutableMapOf<String, Any?>("type" to "stack", "axis" to node.axis.wire).apply {
    putPresent("gap", node.look.gap)
    putPresent("padding", node.look.padding)
    putPresent("align", node.look.align)
    putPresent("justify", node.look.justify)
    putPresent("fill", node.look.fill)
    putPresent("radius", node.look.radius)
    putPresent("grow", node.look.grow)
    put("children", node.children.map(::resolvedJson))
  }

private fun textJson(node: ResolvedText): Map<String, Any?> =
  mutableMapOf<String, Any?>("type" to "text", "role" to node.look.role.wire, "value" to node.value).apply {
    putPresent("color", node.look.color)
    putPresent("lines", node.look.lines)
    putPresent("align", node.look.align)
  }

private fun imageJson(node: ResolvedImage): Map<String, Any?> =
  mutableMapOf<String, Any?>("type" to "image", "source" to node.source, "fit" to node.look.fit.wire).apply {
    putPresent("aspect", node.look.aspect)
    putPresent("width", node.look.width)
    putPresent("radius", node.look.radius)
    putPresent("scrim", node.look.scrim)
    putPresent("grow", node.look.grow)
  }

private fun progressJson(node: ResolvedProgress): Map<String, Any?> =
  mutableMapOf<String, Any?>("type" to "progress", "value" to node.value).apply {
    putPresent("color", node.look.color)
    putPresent("track", node.look.track)
  }

internal fun resolvedJson(node: ResolvedNode): Map<String, Any?> =
  when (node) {
    is ResolvedStack -> stackJson(node)
    is ResolvedText -> textJson(node)
    is ResolvedImage -> imageJson(node)
    is ResolvedProgress -> progressJson(node)
    is ResolvedLink -> mapOf("type" to "link", "href" to node.href, "child" to resolvedJson(node.child))
    is SpacerNode -> mutableMapOf<String, Any?>("type" to "spacer").apply { putPresent("size", node.size) }
    is MarkNode -> mapOf("type" to "mark", "size" to node.size)
  }

internal fun familyJson(family: ResolvedFamily): Map<String, Any?> =
  mutableMapOf<String, Any?>().apply {
    putPresent("href", family.href)
    putPresent("background", family.background)
    put("content", resolvedJson(family.content))
  }
