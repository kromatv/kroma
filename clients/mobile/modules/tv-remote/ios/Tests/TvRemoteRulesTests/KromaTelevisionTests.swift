import Foundation
import Testing

@testable import TvRemoteRules

@Suite("a KROMA TV")
struct KromaTelevisionTests {
  private static let address = KromaAddress(
    server: "https://attic", receiver: "tv-salon-01", token: "old", accessToken: "long",
    headers: ["User-Agent": "Kroma/1"]
  )
  private static let was = Playing(position: 100, total: 6000, runs: true)

  private func row(_ state: String, at positionMs: Double, item: Json = ["title": "Heat"]) -> Json {
    let playing: Json = [
      "item": item, "positionMs": .number(positionMs), "durationMs": .number(6_000_000), "state": .text(state),
    ]
    return .list([["id": "tv-other"], ["id": "tv-salon-01", "nowPlaying": playing]])
  }

  private func television(_ server: StubbedServer) -> KromaTelevision {
    KromaTelevision(address: Self.address, web: { try await server.answer($0) }, wait: atOnce)
  }

  @Test("is told through its server, and says where it is once it did so")
  func carriesOutASkip() async throws {
    let server = StubbedServer([
      .status(204), .status(200, row("playing", at: 100_500)), .status(200, row("playing", at: 110_700)),
    ])

    let playing = try await television(server).carryOut(.skip(10), was: Self.was, restedFor: 0)

    let asked = await server.asked
    #expect(await server.paths == [
      "POST /api/cast/receivers/tv-salon-01/command", "GET /api/cast/receivers", "GET /api/cast/receivers",
    ])
    #expect(asked[0].httpBody.map { String(decoding: $0, as: UTF8.self) }?.contains(#""deltaMs":10000"#) == true)
    #expect(asked[0].value(forHTTPHeaderField: "Authorization") == "Bearer old")
    #expect(asked[0].value(forHTTPHeaderField: "User-Agent") == "Kroma/1")
    #expect(playing == Playing(title: "Heat", position: 110.7, total: 6000, runs: true))
  }

  @Test("is signed in again when the session is over")
  func signsInAgain() async throws {
    let server = StubbedServer([
      .status(401), .status(200, ["token": "new"]), .status(204), .status(200, row("paused", at: 100_000)),
    ])

    let playing = try await television(server).carryOut(.pause, was: Self.was, restedFor: 0)

    let asked = await server.asked
    #expect(asked[1].url?.path == "/api/auth/token")
    #expect(asked[1].httpBody == Data(#"{"accessToken":"long"}"#.utf8))
    #expect(asked[2].value(forHTTPHeaderField: "Authorization") == "Bearer new")
    #expect(playing?.runs == false)
  }

  @Test("is taken at its word on a pause, wherever this phone thought it was")
  func pausesElsewhere() async throws {
    let server = StubbedServer([
      .status(204), .status(200, row("playing", at: 160_000)), .status(200, row("paused", at: 160_500)),
    ])

    let playing = try await television(server).carryOut(.pause, was: Self.was, restedFor: 0)

    #expect(playing == Playing(title: "Heat", position: 160.5, total: 6000, runs: false))
  }

  @Test("names the episode it went on to")
  func namesTheNextEpisode() async throws {
    let item: Json = [
      "title": "x", "showTitle": "The Office", "season": .number(2), "episode": .number(1), "episodeEnd": .number(2),
    ]
    let server = StubbedServer([.status(204)] + Array(repeating: .status(200, row("buffering", at: 3000, item: item)), count: 5))

    let playing = try await television(server).carryOut(.resume, was: Self.was, restedFor: 0)

    #expect(playing == Playing(title: "The Office", episode: "S02E01-E02", position: 3, total: 6000, runs: true))
  }

  @Test("that is off, sent this phone away or stopped plays nothing", arguments: [
    [WebAnswer.status(404)], [.status(403)], [.status(204), .status(200, .list([["id": "tv-salon-01"]]))],
  ])
  func playsNothing(answers: [WebAnswer]) async throws {
    let playing = try await television(StubbedServer(answers)).carryOut(.pause, was: Self.was, restedFor: 0)

    #expect(playing == nil)
  }

  @Test("is asked nothing more once it was stopped")
  func stops() async throws {
    let server = StubbedServer([.status(204)])

    let playing = try await television(server).carryOut(.stop, was: Self.was, restedFor: 0)

    #expect(playing == nil)
    #expect(await server.asked.count == 1)
  }

  @Test("a server in trouble is no answer from the TV", arguments: [
    [WebAnswer.status(500)], [.status(204), .status(502)], [.status(401), .status(401)],
  ])
  func reportsTrouble(answers: [WebAnswer]) async {
    await #expect(throws: TelevisionError.self) {
      try await television(StubbedServer(answers)).carryOut(.pause, was: Self.was, restedFor: 0)
    }
  }
}
