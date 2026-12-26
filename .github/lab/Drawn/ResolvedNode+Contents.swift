extension ResolvedNode {
  /// Every image this node draws, in reading order.
  public var images: [ImageNode<String>] {
    switch self {
    case .image(let node):
      return [node]
    case .stack(let node):
      return node.children.flatMap(\.images)
    case .link(let node):
      return node.child.images
    default:
      return []
    }
  }

  /// Every text this node draws, in reading order.
  public var texts: [String] {
    switch self {
    case .text(let node):
      return [node.value]
    case .stack(let node):
      return node.children.flatMap(\.texts)
    case .link(let node):
      return node.child.texts
    default:
      return []
    }
  }
}
