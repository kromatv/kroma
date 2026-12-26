import Foundation

/// A colour as four components in 0...1.
public struct RGBA: Equatable, Sendable {
  public var red: Double
  public var green: Double
  public var blue: Double
  public var alpha: Double

  public init(red: Double, green: Double, blue: Double, alpha: Double) {
    self.red = red
    self.green = green
    self.blue = blue
    self.alpha = alpha
  }

  /// Reads `#rrggbb`, `#rrggbbaa` or `rgba(r, g, b, a)`; anything else is nil.
  public init?(css: String) {
    let trimmed = css.trimmingCharacters(in: .whitespaces)
    guard let parsed = trimmed.hasPrefix("#") ? RGBA.hex(trimmed.dropFirst()) : RGBA.rgba(trimmed) else {
      return nil
    }
    self = parsed
  }

  private static func hex(_ digits: Substring) -> RGBA? {
    guard digits.count == 6 || digits.count == 8, digits.allSatisfy(\.isHexDigit),
      let value = UInt32(digits, radix: 16) else {
      return nil
    }
    let rgba = digits.count == 8 ? value : value << 8 | 0xFF
    let channel = { (shift: UInt32) in Double(rgba >> shift & 0xFF) / 255 }
    return RGBA(red: channel(24), green: channel(16), blue: channel(8), alpha: channel(0))
  }

  private static func rgba(_ text: String) -> RGBA? {
    guard text.hasPrefix("rgba("), text.hasSuffix(")") else {
      return nil
    }
    let parts = text.dropFirst(5).dropLast().split(separator: ",").compactMap {
      Double($0.trimmingCharacters(in: .whitespaces))
    }
    guard parts.count == 4 else {
      return nil
    }
    return RGBA(red: parts[0] / 255, green: parts[1] / 255, blue: parts[2] / 255, alpha: parts[3])
  }
}
