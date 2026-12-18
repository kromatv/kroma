/// Children in a column, a row, or layered, each child filling a layer.
public struct StackNode<Child: Equatable & Sendable>: Equatable, Sendable {
  public var axis: StackAxis
  public var gap: SpaceName?
  public var padding: SpaceName?
  public var align: StackAlign?
  public var justify: Justify?
  public var fill: String?
  public var radius: RadiusName?
  public var grow: Bool?
  public var children: [Child]
}

extension StackNode: Decodable where Child: Decodable {}
extension StackNode: Encodable where Child: Encodable {}

public struct TextNode<Value: Equatable & Sendable>: Equatable, Sendable {
  public var role: TextRole
  public var value: Value
  public var color: String?
  public var lines: Int?
  public var align: TextAlign?
}

extension TextNode: Decodable where Value: Decodable {}
extension TextNode: Encodable where Value: Encodable {}

/// A picture: a file in the shared images folder or an http(s) URL.
public struct ImageNode<Source: Equatable & Sendable>: Equatable, Sendable {
  public var source: Source
  public var fit: ImageFit
  public var aspect: Double?
  public var width: Double?
  public var radius: RadiusName?
  public var scrim: Bool?
  public var grow: Bool?
}

extension ImageNode: Decodable where Source: Decodable {}
extension ImageNode: Encodable where Source: Encodable {}

/// A thin bar; resolved, `value` is within 0...1.
public struct ProgressNode<Value: Equatable & Sendable>: Equatable, Sendable {
  public var value: Value
  public var color: String?
  public var track: String?
}

extension ProgressNode: Decodable where Value: Decodable {}
extension ProgressNode: Encodable where Value: Encodable {}

/// Fixed space when `size` is set, all the room left otherwise.
public struct SpacerNode: Codable, Equatable, Sendable {
  public var size: SpaceName?
}

public struct MarkNode: Codable, Equatable, Sendable {
  public var size: Double
}

public struct LinkNode<Href: Equatable & Sendable, Child: Equatable & Sendable>: Equatable, Sendable {
  public var href: Href
  public var child: Child
}

extension LinkNode: Decodable where Href: Decodable, Child: Decodable {}
extension LinkNode: Encodable where Href: Encodable, Child: Encodable {}

public struct EachNode: Decodable, Equatable, Sendable {
  public var of: String
  public var limit: Int?
  public var child: WidgetNode
}

public struct WhenNode: Decodable, Equatable, Sendable {
  public var test: String
  public var child: WidgetNode
  public var otherwise: WidgetNode?
}
