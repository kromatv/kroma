/// A node with every binding read, every `each` repeated and every `when`
/// decided: what a renderer draws.
public indirect enum ResolvedNode: Equatable, Sendable {
  case stack(StackNode<ResolvedNode>)
  case text(TextNode<String>)
  case image(ImageNode<String>)
  case progress(ProgressNode<Double>)
  case spacer(SpacerNode)
  case mark(MarkNode)
  case link(LinkNode<String, ResolvedNode>)
}

extension ResolvedNode: Encodable {
  public func encode(to encoder: Encoder) throws {
    switch self {
    case .stack(let node): try NodeType.stack.write(node, to: encoder)
    case .text(let node): try NodeType.text.write(node, to: encoder)
    case .image(let node): try NodeType.image.write(node, to: encoder)
    case .progress(let node): try NodeType.progress.write(node, to: encoder)
    case .spacer(let node): try NodeType.spacer.write(node, to: encoder)
    case .mark(let node): try NodeType.mark.write(node, to: encoder)
    case .link(let node): try NodeType.link.write(node, to: encoder)
    }
  }
}

/// One family's layout filled with a widget's data.
public struct ResolvedFamily: Encodable, Equatable, Sendable {
  public var href: String?
  public var background: String?
  public var content: ResolvedNode
}
