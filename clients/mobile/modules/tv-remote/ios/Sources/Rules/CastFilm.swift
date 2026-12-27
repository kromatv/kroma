import Foundation

/** What a Google Cast device plays, as it last said, and the way to give it orders. */
struct CastFilm: Sendable {
  let talk: CastTalk
  let transport: String
  let session: String
  private(set) var status: Json

  /** What the device at the other end of `talk` plays, nil when nothing does. */
  static func on(_ talk: CastTalk) async throws -> CastFilm? {
    try await talk.connect(to: CastTalk.device)
    let device = try await talk.ask(["type": "GET_STATUS"], of: CastTalk.device, in: .receiver)
    guard let app = device["status"]?["applications"]?.items.first,
      let transport = app["transportId"]?.text, let session = app["sessionId"]?.text
    else {
      return nil
    }
    try await talk.connect(to: transport)
    let film = CastFilm(talk: talk, transport: transport, session: session, status: [:])
    return try await film.asking(["type": "GET_STATUS"])
  }

  var item: String? { media?["customData"]?["itemId"]?.text }
  var media: Json? { status["media"] }
  var origin: Double { media?["customData"]?["originSec"]?.number ?? 0 }
  var position: Double { origin + (status["currentTime"]?.number ?? 0) }
  var runs: Bool { status["playerState"]?.text != "PAUSED" }

  var textTrack: Json? {
    media?["tracks"]?.items.first { $0["type"]?.text == "TEXT" }?["trackId"]
  }

  var showsText: Bool {
    textTrack.map { status["activeTrackIds"]?.items.contains($0) ?? false } ?? false
  }

  /** Gives the player an order about the film and reads its answer, nil once it plays
   nothing any more. */
  func told(_ order: Json) async throws -> CastFilm? {
    var addressed = order
    addressed["mediaSessionId"] = status["mediaSessionId"]
    return try await asking(addressed)
  }

  /** Puts another film in its place. */
  func replaced(by load: Json) async throws -> CastFilm? {
    var fresh = self
    fresh.status = [:]
    return try await fresh.asking(load)
  }

  func stop() async throws {
    _ = try await talk.ask(["type": "STOP", "sessionId": .text(session)], of: CastTalk.device, in: .receiver)
  }

  private func asking(_ question: Json) async throws -> CastFilm? {
    let answer = try await talk.ask(question, of: transport, in: .media)
    guard answer["type"]?.text == "MEDIA_STATUS" else {
      throw TelevisionError("the TV answered \(answer["type"]?.text ?? "nothing")")
    }
    guard let said = answer["status"]?.items.first, said["playerState"]?.text != "IDLE" else {
      return nil
    }
    var film = self
    film.status = said
    film.status["media"] = said["media"] ?? media
    return film
  }
}
