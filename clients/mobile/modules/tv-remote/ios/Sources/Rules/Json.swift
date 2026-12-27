import Foundation

enum Json: Equatable, Sendable {
  case null
  case bool(Bool)
  case number(Double)
  case text(String)
  case list([Json])
  case object([String: Json])

  subscript(key: String) -> Json? {
    get {
      guard case .object(let fields) = self else {
        return nil
      }
      return fields[key]
    }
    set {
      guard case .object(var fields) = self else {
        return
      }
      fields[key] = newValue
      self = .object(fields)
    }
  }

  var text: String? {
    guard case .text(let text) = self else {
      return nil
    }
    return text
  }

  var number: Double? {
    guard case .number(let number) = self else {
      return nil
    }
    return number
  }

  var items: [Json] {
    guard case .list(let items) = self else {
      return []
    }
    return items
  }
}

extension Json: Codable {
  init(from decoder: Decoder) throws {
    let value = try decoder.singleValueContainer()
    if value.decodeNil() {
      self = .null
    } else if let bool = try? value.decode(Bool.self) {
      self = .bool(bool)
    } else if let number = try? value.decode(Double.self) {
      self = .number(number)
    } else if let text = try? value.decode(String.self) {
      self = .text(text)
    } else if let items = try? value.decode([Json].self) {
      self = .list(items)
    } else {
      self = .object(try value.decode([String: Json].self))
    }
  }

  func encode(to encoder: Encoder) throws {
    var value = encoder.singleValueContainer()
    switch self {
    case .null: try value.encodeNil()
    case .bool(let bool): try value.encode(bool)
    case .number(let number): try Int(exactly: number).map { try value.encode($0) } ?? value.encode(number)
    case .text(let text): try value.encode(text)
    case .list(let items): try value.encode(items)
    case .object(let fields): try value.encode(fields)
    }
  }
}

extension Json: ExpressibleByStringLiteral, ExpressibleByBooleanLiteral, ExpressibleByDictionaryLiteral {
  init(stringLiteral text: String) {
    self = .text(text)
  }

  init(booleanLiteral bool: Bool) {
    self = .bool(bool)
  }

  init(dictionaryLiteral fields: (String, Json)...) {
    self = .object(Dictionary(uniqueKeysWithValues: fields))
  }
}
