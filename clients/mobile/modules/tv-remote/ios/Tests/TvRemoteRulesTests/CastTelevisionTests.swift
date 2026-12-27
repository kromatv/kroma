import Foundation
import Testing

@testable import TvRemoteRules

@Suite("a Google Cast device")
struct CastTelevisionTests {
  private static let stream = "https://attic/api/items/i1/hls/copy/300/0/index.m3u8?t=ticket"
  private static let running: Json = [
    "type": "RECEIVER_STATUS",
    "status": ["applications": .list([["transportId": "web-1", "sessionId": "s1"]])],
  ]
  private static let was = Playing(position: 330, total: 6000, runs: true)

  private func status(_ state: String, at second: Double, item: String = "i1", showing text: Bool = false) -> Json {
    let track: Json = ["trackId": .number(2), "type": "TEXT"]
    let media: Json = [
      "contentId": .text(Self.stream), "contentUrl": .text(Self.stream), "contentType": "application/x-mpegURL",
      "hlsSegmentFormat": "fmp4", "tracks": .list([track]),
      "customData": ["itemId": .text(item), "originSec": .number(298.5), "rung": .number(0)],
    ]
    return ["type": "MEDIA_STATUS", "status": .list([[
      "mediaSessionId": .number(4), "playerState": .text(state), "currentTime": .number(second),
      "activeTrackIds": .list(text ? [.number(2)] : []), "media": media,
    ]])]
  }

  private func television(_ device: StubbedDevice, _ server: StubbedServer = StubbedServer([])) -> CastTelevision {
    CastTelevision(
      address: CastAddress(host: "192.0.2.7", item: "i1"), open: { _ in device },
      web: { try await server.answer($0) }, wait: atOnce
    )
  }

  @Test("is paused where it stands")
  func pauses() async throws {
    let device = StubbedDevice(answers: [Self.running, status("PLAYING", at: 31), status("PAUSED", at: 31.5)])

    let playing = try await television(device).carryOut(.pause, was: Self.was, restedFor: 0)

    let heard = await device.heard
    #expect(playing == Playing(position: 330, total: 6000, runs: false))
    #expect(heard.map(\.destination).contains("web-1"))
    #expect(heard.contains { $0.payload["type"] == "PONG" })
    #expect(await device.questions.last == [
      "type": "PAUSE", "mediaSessionId": .number(4), "requestId": .number(3),
    ])
  }

  @Test("is let go even when it says nothing", .timeLimit(.minutes(1)))
  func hangsUp() async {
    let device = StubbedDevice(answers: [])

    await #expect(throws: TelevisionError.self) {
      try await television(device).carryOut(.pause, was: Self.was, restedFor: 0)
    }

    for await _ in device.closing {}
  }

  @Test("skips from where it is, in seconds of the stream it was sent")
  func skips() async throws {
    let device = StubbedDevice(answers: [Self.running, status("PLAYING", at: 31), status("PLAYING", at: 41)])

    let playing = try await television(device).carryOut(.skip(10), was: Self.was, restedFor: 0)

    #expect(playing == Playing(position: 339.5, total: 6000, runs: true))
    #expect(await device.questions.last?["currentTime"] == .number(41))
  }

  @Test("gets a new stream to go back past where the last one began")
  func reloadsBeforeTheAnchor() async throws {
    let server = StubbedServer([.status(503), .status(200, headers: ["x-hls-start": "290.25"])])
    let device = StubbedDevice(answers: [Self.running, status("PLAYING", at: 3), status("PLAYING", at: 0)])

    let playing = try await television(device, server).carryOut(.skip(-10), was: Self.was, restedFor: 0)

    let load = await device.questions.last
    let fresh = "https://attic/api/items/i1/hls/copy/292/0/index.m3u8?t=ticket"
    #expect(playing == Playing(position: 291.5, total: 6000, runs: true))
    #expect(await server.asked.map(\.url?.absoluteString) == [fresh, fresh])
    #expect(load?["type"] == "LOAD")
    #expect(load?["autoplay"] == true)
    #expect(load?["currentTime"] == .number(1.25))
    #expect(load?["customData"] == ["itemId": "i1", "originSec": .number(290.25), "rung": .number(0)])
    #expect(load?["media"]?["contentUrl"] == .text(fresh))
    #expect(load?["media"]?["contentId"] == .text(fresh))
    #expect(load?["media"]?["duration"] == .number(5709.75))
    #expect(load?["media"]?["hlsSegmentFormat"] == "fmp4")
    #expect(load?["media"]?["tracks"] == nil)
  }

  @Test("gets a new stream with its subtitles after a long pause")
  func resumesAfterALongPause() async throws {
    let server = StubbedServer([.status(200)])
    let device = StubbedDevice(answers: [
      Self.running, status("PAUSED", at: 31, showing: true), ["type": "MEDIA_STATUS", "status": .list([["playerState": "BUFFERING", "mediaSessionId": .number(5)]])],
      status("BUFFERING", at: 0), status("PLAYING", at: 0, showing: true),
    ])

    let playing = try await television(device, server).carryOut(.resume, was: Self.was, restedFor: 600)

    let questions = await device.questions
    #expect(playing?.runs == true)
    #expect(questions.map { $0["type"]?.text } == ["GET_STATUS", "GET_STATUS", "LOAD", "GET_STATUS", "EDIT_TRACKS_INFO"])
    #expect(questions.last?["activeTrackIds"] == .list([.number(2)]))
  }

  @Test("plays on by itself after a short pause, or when somebody already took it up", arguments: [
    ("PAUSED", 100.0), ("PLAYING", 600.0),
  ])
  func resumesTheSameStream(state: String, restedFor: TimeInterval) async throws {
    let device = StubbedDevice(answers: [Self.running, status(state, at: 31), status("PLAYING", at: 31)])

    let playing = try await television(device).carryOut(.resume, was: Self.was, restedFor: restedFor)

    #expect(playing?.runs == true)
    #expect(await device.questions.last?["type"] == "PLAY")
  }

  @Test("is let go when it is stopped")
  func stops() async throws {
    let device = StubbedDevice(answers: [Self.running, status("PLAYING", at: 31), Self.running])

    let playing = try await television(device).carryOut(.stop, was: Self.was, restedFor: 0)

    #expect(playing == nil)
    #expect(await device.questions.last == ["type": "STOP", "sessionId": "s1", "requestId": .number(3)])
  }

  @Test("that plays nothing, or another title, is left alone", arguments: [
    [["type": "RECEIVER_STATUS", "status": [:]]], [Self.running, ["type": "MEDIA_STATUS", "status": .list([])]],
    [Self.running, ["type": "MEDIA_STATUS", "status": .list([["playerState": "IDLE", "idleReason": "FINISHED"]])]],
    [Self.running, ["type": "MEDIA_STATUS", "status": .list([["playerState": "PLAYING"]])]],
  ] as [[Json]])
  func leavesOthersAlone(answers: [Json]) async throws {
    let device = StubbedDevice(answers: answers)

    let playing = try await television(device).carryOut(.pause, was: Self.was, restedFor: 0)

    #expect(playing == nil)
    #expect(await device.questions.count == answers.count)
  }

  @Test("that refuses an order is an error")
  func refuses() async {
    let device = StubbedDevice(answers: [Self.running, status("PLAYING", at: 31), ["type": "INVALID_REQUEST"]])

    await #expect(throws: TelevisionError("the TV answered INVALID_REQUEST")) {
      try await television(device).carryOut(.pause, was: Self.was, restedFor: 0)
    }
  }

  @Test("a stream the server gives no more is an error")
  func losesItsStream() async {
    let device = StubbedDevice(answers: [Self.running, status("PAUSED", at: 31)])

    await #expect(throws: TelevisionError.self) {
      try await television(device, StubbedServer([.status(401)])).carryOut(.resume, was: Self.was, restedFor: 600)
    }
  }
}
