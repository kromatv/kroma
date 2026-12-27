import Foundation

enum CastNamespace: String, Sendable {
  case connection = "urn:x-cast:com.google.cast.tp.connection"
  case heartbeat = "urn:x-cast:com.google.cast.tp.heartbeat"
  case receiver = "urn:x-cast:com.google.cast.receiver"
  case media = "urn:x-cast:com.google.cast.media"
}

/** One message to or from a Google Cast device, a protocol buffer with JSON in it. */
struct CastMessage: Equatable, Sendable {
  private enum Field: Int {
    case version = 1
    case source, destination, namespace, payloadType, payload
  }

  private static let ofVarint = 0
  private static let ofLength = 2

  var source: String
  var destination: String
  var namespace: String
  var payload: Json

  init(from source: String, to destination: String, in namespace: CastNamespace, _ payload: Json) {
    self.source = source
    self.destination = destination
    self.namespace = namespace.rawValue
    self.payload = payload
  }

  var data: Data {
    get throws {
      let json = try JSONEncoder().encode(payload)
      return Self.number(.version, 0) + Self.bytes(.source, Data(source.utf8))
        + Self.bytes(.destination, Data(destination.utf8)) + Self.bytes(.namespace, Data(namespace.utf8))
        + Self.number(.payloadType, 0) + Self.bytes(.payload, json)
    }
  }

  init?(_ data: Data) {
    var rest = data[...]
    var texts: [Field: Data] = [:]
    while let key = Self.varint(&rest) {
      guard let value = Self.varint(&rest) else {
        return nil
      }
      if key & 7 == Self.ofLength {
        guard value <= rest.count else {
          return nil
        }
        Field(rawValue: key >> 3).map { texts[$0] = Data(rest.prefix(value)) }
        rest = rest.dropFirst(value)
      } else if key & 7 != Self.ofVarint {
        return nil
      }
    }
    let text = { (field: Field) in String(decoding: texts[field] ?? Data(), as: UTF8.self) }
    source = text(.source)
    destination = text(.destination)
    namespace = text(.namespace)
    payload = texts[.payload].flatMap { try? JSONDecoder().decode(Json.self, from: $0) } ?? .null
  }

  private static func number(_ field: Field, _ value: Int) -> Data {
    varint(field.rawValue << 3 | ofVarint) + varint(value)
  }

  private static func bytes(_ field: Field, _ value: Data) -> Data {
    varint(field.rawValue << 3 | ofLength) + varint(value.count) + value
  }

  private static func varint(_ value: Int) -> Data {
    var rest = value
    var bytes = Data()
    while rest > 127 {
      bytes.append(UInt8(rest & 127 | 128))
      rest >>= 7
    }
    bytes.append(UInt8(rest))
    return bytes
  }

  private static func varint(_ data: inout Data.SubSequence) -> Int? {
    var value = 0
    var shift = 0
    while shift < 63, let byte = data.popFirst() {
      value |= Int(byte & 127) << shift
      shift += 7
      if byte < 128 {
        return value
      }
    }
    return nil
  }
}
