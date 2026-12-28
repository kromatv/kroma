import Foundation

/** The connection to a Google Cast device, one whole message at a time. */
protocol CastWire: Sendable {
  func send(_ message: Data) async throws
  func receive() async throws -> Data
  func close()
}

/** A conversation with a Google Cast device: each question waits for its answer. */
actor CastTalk {
  static let device = "receiver-0"

  private static let me = "sender-kroma-remote"

  private let wire: any CastWire
  private var asked = 0

  init(over wire: any CastWire) {
    self.wire = wire
  }

  func connect(to destination: String) async throws {
    try await say(["type": "CONNECT"], to: destination, in: .connection)
  }

  func ask(_ question: Json, of destination: String, in namespace: CastNamespace) async throws -> Json {
    asked += 1
    let id = Json.number(Double(asked))
    var numbered = question
    numbered["requestId"] = id
    try await say(numbered, to: destination, in: namespace)
    while true {
      let heard = try await listen()
      if heard.payload["requestId"] == id {
        return heard.payload
      }
    }
  }

  private func listen() async throws -> CastMessage {
    while true {
      guard let heard = CastMessage(try await wire.receive()) else {
        continue
      }
      guard heard.namespace == CastNamespace.heartbeat.rawValue else {
        return heard
      }
      if heard.payload["type"]?.text == "PING" {
        try await say(["type": "PONG"], to: heard.source, in: .heartbeat)
      }
    }
  }

  private func say(_ payload: Json, to destination: String, in namespace: CastNamespace) async throws {
    try await wire.send(CastMessage(from: Self.me, to: destination, in: namespace, payload).data)
  }
}
