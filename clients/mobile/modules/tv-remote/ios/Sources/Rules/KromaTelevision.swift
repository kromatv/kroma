import Foundation

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

/** Where a TV that runs KROMA is reached, and as whom. */
struct KromaAddress: Codable, Equatable, Sendable {
  let server: String
  let receiver: String
  let token: String
  let accessToken: String
  let headers: [String: String]
}

/** A TV that runs KROMA, driven through its server. */
struct KromaTelevision: Television {
  private static let gone = [403, 404]
  private static let looks = 5
  private static let pause: Duration = .milliseconds(600)
  private static let near = 4.0

  let address: KromaAddress
  let web: Web
  let wait: Wait

  func carryOut(_ order: RemoteOrder, was: Playing, restedFor _: TimeInterval) async throws -> Playing? {
    let session = KromaSession(address: address, web: web)
    let path = "cast/receivers/\(address.receiver)/command"
    let answer = try await session.ask("POST", path, order.command)
    guard !Self.gone.contains(answer.status), order != .stop else {
      return nil
    }
    guard (200..<300).contains(answer.status) else {
      throw TelevisionError("the server refused the order: \(answer.status)")
    }
    return try await settled(session, after: order, on: was.after(order))
  }

  /** What the TV says once it did as it was told, or what it last said when it did not. */
  private func settled(_ session: KromaSession, after order: RemoteOrder, on wanted: Playing) async throws -> Playing? {
    var said: Playing?
    for _ in 0..<Self.looks {
      try await wait(Self.pause)
      said = try await playing(session)
      guard let now = said else {
        return nil
      }
      if Self.did(order, now, wanted) {
        return now
      }
    }
    return said
  }

  private static func did(_ order: RemoteOrder, _ now: Playing, _ wanted: Playing) -> Bool {
    if case .skip = order {
      return abs(now.position - wanted.position) <= near
    }
    return now.runs == wanted.runs
  }

  private func playing(_ session: KromaSession) async throws -> Playing? {
    let answer = try await session.ask("GET", "cast/receivers", nil)
    guard answer.status == 200, let rows = answer.json?.items else {
      throw TelevisionError("the server did not list its TVs: \(answer.status)")
    }
    return rows.first { $0["id"]?.text == address.receiver }?["nowPlaying"].flatMap(Playing.init(nowPlaying:))
  }
}

extension RemoteOrder {
  fileprivate var command: Json {
    switch self {
    case .pause: ["type": "pause"]
    case .resume: ["type": "resume"]
    case .skip(let seconds): ["type": "skip", "deltaMs": .number(seconds * 1000)]
    case .stop: ["type": "stop"]
    }
  }
}

extension Playing {
  fileprivate init?(nowPlaying: Json) {
    guard let item = nowPlaying["item"], let position = nowPlaying["positionMs"]?.number else {
      return nil
    }
    title = item["showTitle"]?.text ?? item["metadata"]?["title"]?.text ?? item["title"]?.text
    episode = Playing.episodeTag(item)
    self.position = position / 1000
    total = nowPlaying["durationMs"]?.number.map { $0 / 1000 }
    runs = nowPlaying["state"]?.text != "paused"
  }

  private static func episodeTag(_ item: Json) -> String? {
    guard let season = item["season"]?.number, let episode = item["episode"]?.number else {
      return nil
    }
    let tag = "S\(padded(season))E\(padded(episode))"
    guard let end = item["episodeEnd"]?.number, end > episode else {
      return tag
    }
    return "\(tag)-E\(padded(end))"
  }

  private static func padded(_ number: Double) -> String {
    String(format: "%02d", Int(number))
  }
}
