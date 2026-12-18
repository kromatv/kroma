/// A value a template either writes as is or binds to a dotted path in the
/// widget's data (`{ "bind": "items.0.title" }`).
public enum TemplateValue<Literal: Codable & Equatable & Sendable>: Equatable, Sendable {
  case literal(Literal)
  case bound(String)
}

public typealias TextValue = TemplateValue<String>
public typealias NumberValue = TemplateValue<Double>

private struct BindingObject: Codable {
  let bind: String
}

extension TemplateValue: Codable {
  public init(from decoder: Decoder) throws {
    if let literal = try? decoder.singleValueContainer().decode(Literal.self) {
      self = .literal(literal)
    } else {
      self = .bound(try BindingObject(from: decoder).bind)
    }
  }

  public func encode(to encoder: Encoder) throws {
    switch self {
    case .literal(let literal):
      var container = encoder.singleValueContainer()
      try container.encode(literal)
    case .bound(let path):
      try BindingObject(bind: path).encode(to: encoder)
    }
  }
}
