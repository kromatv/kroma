enum NodeType: String, Codable {
  case stack, text, image, progress, spacer, mark, link, each, when

  private enum Key: String, CodingKey {
    case type
  }

  static func read(from decoder: Decoder) throws -> NodeType {
    try decoder.container(keyedBy: Key.self).decode(NodeType.self, forKey: .type)
  }

  func write(_ payload: Encodable, to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: Key.self)
    try container.encode(self, forKey: .type)
    try payload.encode(to: encoder)
  }
}
