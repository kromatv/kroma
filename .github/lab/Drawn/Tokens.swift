public struct TypeStyle: Decodable, Equatable, Sendable {
  public var size: Double
  public var weight: Int
  public var lineHeight: Double
  public var tracking: Double
  public var uppercase: Bool
}

public struct TypeScale: Decodable, Equatable, Sendable {
  public var heading: TypeStyle
  public var title: TypeStyle
  public var subtitle: TypeStyle
  public var detail: TypeStyle

  public subscript(role: TextRole) -> TypeStyle {
    switch role {
    case .heading: heading
    case .title: title
    case .subtitle: subtitle
    case .detail: detail
    }
  }
}

/// One stop of the gradient a `scrim` draws, `at` measured from the bottom edge.
public struct ScrimStop: Decodable, Equatable, Sendable {
  public var at: Double
  public var alpha: Double
}

/// The values a template's names stand for. A name the bundle lacks reads as
/// zero space, a square corner, or no colour.
public struct Tokens: Decodable, Equatable, Sendable {
  public var colors: [String: String]
  public var space: [SpaceName: Double]
  public var radius: [RadiusName: Double]
  public var type: TypeScale
  public var scrim: [ScrimStop]

  public func space(_ name: SpaceName?) -> Double {
    name.flatMap { space[$0] } ?? 0
  }

  public func radius(_ name: RadiusName?) -> Double {
    name.flatMap { radius[$0] } ?? 0
  }

  public func color(_ name: String?) -> RGBA? {
    name.flatMap { colors[$0] }.flatMap(RGBA.init(css:))
  }
}
