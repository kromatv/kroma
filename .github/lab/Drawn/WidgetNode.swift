/// One node of a widget's layout, as the template bundle carries it.
public indirect enum WidgetNode: Equatable, Sendable {
  case stack(StackNode<WidgetNode>)
  case text(TextNode<TextValue>)
  case image(ImageNode<TextValue>)
  case progress(ProgressNode<NumberValue>)
  case spacer(SpacerNode)
  case mark(MarkNode)
  case link(LinkNode<TextValue, WidgetNode>)
  case each(EachNode)
  case when(WhenNode)
}

extension WidgetNode: Decodable {
  public init(from decoder: Decoder) throws {
    switch try NodeType.read(from: decoder) {
    case .stack: self = .stack(try StackNode(from: decoder))
    case .text: self = .text(try TextNode(from: decoder))
    case .image: self = .image(try ImageNode(from: decoder))
    case .progress: self = .progress(try ProgressNode(from: decoder))
    case .spacer: self = .spacer(try SpacerNode(from: decoder))
    case .mark: self = .mark(try MarkNode(from: decoder))
    case .link: self = .link(try LinkNode(from: decoder))
    case .each: self = .each(try EachNode(from: decoder))
    case .when: self = .when(try WhenNode(from: decoder))
    }
  }
}
