extension JSONValue {
  var isTruthy: Bool {
    switch self {
    case .null:
      return false
    case .bool(let value):
      return value
    case .number(let value):
      return value != 0 && !value.isNaN
    case .string(let value):
      return !value.isEmpty
    case .array(let items):
      return !items.isEmpty
    case .object:
      return true
    }
  }

  var printed: String? {
    switch self {
    case .string(let value):
      return value
    case .number(let value):
      return JSONValue.print(value)
    default:
      return nil
    }
  }

  private static let largestExactInteger = 9_007_199_254_740_992.0

  private static func print(_ number: Double) -> String {
    let isWhole = number.rounded() == number && abs(number) < largestExactInteger
    return isWhole ? String(Int64(number)) : "\(number)"
  }
}
