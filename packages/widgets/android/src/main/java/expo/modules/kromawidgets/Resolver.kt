package expo.modules.kromawidgets

internal sealed interface ResolvedNode

internal data class ResolvedStack(val axis: Axis, val look: StackLook, val children: List<ResolvedNode>) : ResolvedNode

internal data class ResolvedText(val value: String, val look: TextLook) : ResolvedNode

internal data class ResolvedImage(val source: String, val look: ImageLook) : ResolvedNode

internal data class ResolvedProgress(val value: Double, val look: ProgressLook) : ResolvedNode

internal data class ResolvedLink(val href: String, val child: ResolvedNode) : ResolvedNode

internal data class ResolvedFamily(val href: String?, val background: String?, val content: ResolvedNode)

private fun resolveEach(node: EachNode, scope: Scope): List<ResolvedNode> {
  val items = list(node.of, scope)
  return items.take(node.limit ?: items.size).flatMap { resolveNode(node.child, Scope(scope.root, Item(it))) }
}

private fun resolveWhen(node: WhenNode, scope: Scope): List<ResolvedNode> {
  val branch = if (truthy(read(node.test, scope))) node.child else node.otherwise
  return branch?.let { resolveNode(it, scope) } ?: emptyList()
}

private fun resolveLink(node: LinkNode, scope: Scope): List<ResolvedNode> {
  val child = asOne(resolveNode(node.child, scope))
  val href = text(node.href, scope)
  return listOf(if (href.isEmpty()) child else ResolvedLink(href, child))
}

private fun resolveImage(node: ImageNode, scope: Scope): List<ResolvedNode> {
  val source = text(node.source, scope)
  return if (source.isEmpty()) emptyList() else listOf(ResolvedImage(source, node.look))
}

internal fun resolveNode(node: WidgetNode, scope: Scope): List<ResolvedNode> =
  when (node) {
    is StackNode -> listOf(ResolvedStack(node.axis, node.look, node.children.flatMap { resolveNode(it, scope) }))
    is TextNode -> listOf(ResolvedText(text(node.value, scope), node.look))
    is ImageNode -> resolveImage(node, scope)
    is ProgressNode -> listOf(ResolvedProgress(fraction(node.value, scope), node.look))
    is LinkNode -> resolveLink(node, scope)
    is EachNode -> resolveEach(node, scope)
    is WhenNode -> resolveWhen(node, scope)
    is SpacerNode -> listOf(node)
    is MarkNode -> listOf(node)
  }

private fun asOne(nodes: List<ResolvedNode>): ResolvedNode =
  nodes.singleOrNull() ?: ResolvedStack(Axis.COLUMN, StackLook(), nodes)

internal fun resolveFamily(template: FamilyTemplate, data: Any?): ResolvedFamily {
  val scope = Scope(data)
  val href = template.href?.let { text(it, scope) }.orEmpty()
  return ResolvedFamily(href.ifEmpty { null }, template.background, asOne(resolveNode(template.content, scope)))
}
