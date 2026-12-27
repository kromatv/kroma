import Foundation
import Testing

@testable import TvRemoteRules

@Suite("an order")
struct RemoteOrderTests {
  @Test("is read from the button that was pressed", arguments: [
    ("remote.pause", RemoteOrder.pause), ("remote.resume", .resume), ("remote.back", .skip(-10)),
    ("remote.forward", .skip(10)), ("remote.stop", .stop),
  ])
  func reads(button: String, order: RemoteOrder) {
    #expect(RemoteOrder(button: button) == order)
  }

  @Test("is none for the button of another activity", arguments: ["downloads.pause", "remote.dance", "pause", ""])
  func ignores(button: String) {
    #expect(RemoteOrder(button: button) == nil)
  }

  @Test("never leaves the film", arguments: [(3.0, -10.0, 0.0), (95.0, 10.0, 100.0), (50.0, 10.0, 60.0)])
  func staysInTheFilm(from: Double, by: Double, to: Double) {
    let playing = Playing(position: from, total: 100, runs: true)

    #expect(playing.after(.skip(by)) == Playing(position: to, total: 100, runs: true))
  }
}

@Suite("a message to a Google Cast device")
struct CastMessageTests {
  @Test("reads back as it was written")
  func roundTrips() throws {
    let payload: Json = ["type": "LOAD", "text": .text(String(repeating: "é", count: 300)), "n": .number(1.5), "id": .number(3)]
    let message = CastMessage(from: "a", to: "b", in: .media, payload)

    let data = try message.data

    #expect(CastMessage(data) == message)
    #expect(String(decoding: data, as: UTF8.self).contains(#""id":3"#))
  }

  @Test("is none when it is cut short")
  func refusesACutOne() throws {
    let data = try CastMessage(from: "a", to: "b", in: .media, ["type": "PLAY"]).data

    #expect(CastMessage(data.dropLast(3)) == nil)
  }
}
