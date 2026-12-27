import Foundation

@testable import TvRemoteRules

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

/** A Google Cast device that answers each question with the next thing it was given. */
actor StubbedDevice: CastWire {
  nonisolated let (closing, line) = AsyncStream.makeStream(of: Void.self)
  private(set) var heard: [CastMessage] = []
  private var answers: [Json]
  private var unread: [CastMessage] = []

  init(answers: [Json]) {
    self.answers = answers
  }

  var questions: [Json] {
    heard.map(\.payload).filter { $0["requestId"] != nil }
  }

  func send(_ message: Data) throws {
    guard let message = CastMessage(message) else {
      return
    }
    heard.append(message)
    guard let id = message.payload["requestId"], !answers.isEmpty else {
      return
    }
    var answer = answers.removeFirst()
    answer["requestId"] = id
    unread.append(.init(from: "receiver-0", to: "*", in: .heartbeat, ["type": "PING"]))
    unread.append(.init(from: message.destination, to: "*", in: .media, ["type": "MEDIA_STATUS", "requestId": .number(0)]))
    unread.append(.init(from: message.destination, to: message.source, in: .media, answer))
  }

  func receive() throws -> Data {
    guard !unread.isEmpty else {
      throw TelevisionError("silence")
    }
    return try unread.removeFirst().data
  }

  nonisolated func close() {
    line.finish()
  }
}

/** A server that answers each request with the next thing it was given. */
actor StubbedServer {
  private(set) var asked: [URLRequest] = []
  private var answers: [WebAnswer]

  init(_ answers: [WebAnswer]) {
    self.answers = answers
  }

  var paths: [String] {
    asked.map { "\($0.httpMethod ?? "GET") \($0.url?.path ?? "")" }
  }

  func answer(_ request: URLRequest) throws -> WebAnswer {
    asked.append(request)
    guard !answers.isEmpty else {
      throw TelevisionError("no answer left")
    }
    return answers.removeFirst()
  }
}

extension WebAnswer {
  static func status(_ status: Int, _ json: Json = .null, headers: [String: String] = [:]) -> WebAnswer {
    WebAnswer(status: status, headers: headers, body: (try? JSONEncoder().encode(json)) ?? Data())
  }
}

let atOnce: Wait = { _ in try Task.checkCancellation() }
