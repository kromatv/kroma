extension FamilyTemplate {
  /// Fills this layout with a widget's data, as `resolveFamily` in
  /// `src/resolve/resolve.ts` does.
  public func resolve(_ data: JSONValue) -> ResolvedFamily {
    let scope = Scope(root: data)
    let target = href.map(scope.text) ?? ""
    return ResolvedFamily(
      href: target.isEmpty ? nil : target,
      background: background,
      content: ResolvedNode.one(of: content.resolve(in: scope))
    )
  }
}

extension WidgetNode {
  func resolve(in scope: Scope) -> [ResolvedNode] {
    switch self {
    case .stack(let node):
      return [.stack(node.resolve(in: scope))]
    case .text(let node):
      return [.text(node.with(value: scope.text(node.value)))]
    case .image(let node):
      let source = scope.text(node.source)
      return source.isEmpty ? [] : [.image(node.with(source: source))]
    case .progress(let node):
      return [.progress(node.with(value: scope.fraction(node.value)))]
    case .spacer(let node):
      return [.spacer(node)]
    case .mark(let node):
      return [.mark(node)]
    case .link(let node):
      return node.resolve(in: scope)
    case .each(let node):
      return node.resolve(in: scope)
    case .when(let node):
      return node.resolve(in: scope)
    }
  }
}

extension ResolvedNode {
  static func one(of nodes: [ResolvedNode]) -> ResolvedNode {
    if nodes.count == 1, let only = nodes.first {
      return only
    }
    return .stack(StackNode(axis: .column, children: nodes))
  }
}

extension StackNode where Child == WidgetNode {
  func resolve(in scope: Scope) -> StackNode<ResolvedNode> {
    StackNode<ResolvedNode>(
      axis: axis, gap: gap, padding: padding, align: align, justify: justify,
      fill: fill, radius: radius, grow: grow,
      children: children.flatMap { $0.resolve(in: scope) }
    )
  }
}

extension LinkNode where Href == TextValue, Child == WidgetNode {
  func resolve(in scope: Scope) -> [ResolvedNode] {
    let resolved = ResolvedNode.one(of: child.resolve(in: scope))
    let target = scope.text(href)
    return target.isEmpty ? [resolved] : [.link(LinkNode<String, ResolvedNode>(href: target, child: resolved))]
  }
}

extension EachNode {
  func resolve(in scope: Scope) -> [ResolvedNode] {
    scope.list(of).prefix(limit ?? .max).flatMap { item in
      child.resolve(in: Scope(root: scope.root, item: item))
    }
  }
}

extension WhenNode {
  func resolve(in scope: Scope) -> [ResolvedNode] {
    let branch = scope.read(test)?.isTruthy == true ? child : otherwise
    return branch?.resolve(in: scope) ?? []
  }
}
