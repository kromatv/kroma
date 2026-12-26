struct Scope {
  var root: JSONValue
  var item: JSONValue?

  func read(_ path: String) -> JSONValue? {
    let absolute = path.hasPrefix("/")
    let start = absolute || item == nil ? root : item
    let keys = (absolute ? path.dropFirst() : Substring(path)).split(separator: ".")
    return keys.reduce(start) { value, key in value.flatMap { Scope.step($0, String(key)) } }
  }

  func text(_ value: TextValue) -> String {
    switch value {
    case .literal(let literal):
      return literal
    case .bound(let path):
      return read(path)?.printed ?? ""
    }
  }

  func fraction(_ value: NumberValue) -> Double {
    switch value {
    case .literal(let number):
      return Scope.clamped(number)
    case .bound(let path):
      guard case .number(let number) = read(path) else {
        return 0
      }
      return Scope.clamped(number)
    }
  }

  func list(_ path: String) -> [JSONValue] {
    guard case .array(let items) = read(path) else {
      return []
    }
    return items
  }

  private static func clamped(_ number: Double) -> Double {
    number.isNaN ? 0 : min(1, max(0, number))
  }

  private static func step(_ value: JSONValue, _ key: String) -> JSONValue? {
    switch value {
    case .array(let items):
      guard key.allSatisfy(\.isASCIIDigit), let index = Int(key), items.indices.contains(index) else {
        return nil
      }
      return items[index]
    case .object(let fields):
      return fields[key]
    default:
      return nil
    }
  }
}

extension Character {
  fileprivate var isASCIIDigit: Bool {
    isASCII && isNumber
  }
}
