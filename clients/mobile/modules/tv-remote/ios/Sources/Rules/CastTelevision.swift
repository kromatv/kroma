import Foundation

/** Where a Google Cast device is on the network, and the title this phone put there. */
struct CastAddress: Codable, Equatable, Sendable {
  let host: String
  let item: String
}

/** A Google Cast device, driven over the local network. */
struct CastTelevision: Television {
  private static let streamIsOver: TimeInterval = 150

  let address: CastAddress
  let open: @Sendable (String) async throws -> any CastWire
  let web: Web
  let wait: Wait

  func carryOut(_ order: RemoteOrder, was: Playing, restedFor: TimeInterval) async throws -> Playing? {
    let wire = try await open(address.host)
    defer { wire.close() }
    guard let film = try await CastFilm.on(CastTalk(over: wire)), film.item == address.item else {
      return nil
    }
    guard order != .stop else {
      try await film.stop()
      return nil
    }
    var wanted = was
    wanted.runs = film.runs
    wanted.position = film.position
    wanted = wanted.after(order)
    let tooOld = !film.runs && restedFor > Self.streamIsOver
    if order != .pause, tooOld || wanted.position < film.origin {
      return try await reloaded(film, to: wanted) == nil ? nil : wanted
    }
    guard let said = try await film.told(order.request(to: wanted, of: film)) else {
      return nil
    }
    wanted.position = said.position
    return wanted
  }

  private func reloaded(_ film: CastFilm, to wanted: Playing) async throws -> CastFilm? {
    let load = try await CastReload(film: film, web: web, wait: wait).request(to: wanted)
    guard let fresh = try await film.replaced(by: load) else {
      return nil
    }
    return film.showsText ? try await withText(fresh) : fresh
  }

  private func withText(_ film: CastFilm) async throws -> CastFilm? {
    var latest = film
    for _ in 0..<6 {
      if let track = latest.textTrack {
        return try await latest.told(["type": "EDIT_TRACKS_INFO", "activeTrackIds": .list([track])])
      }
      try await wait(.milliseconds(500))
      guard let next = try await latest.told(["type": "GET_STATUS"]) else {
        return nil
      }
      latest = next
    }
    return latest
  }
}

extension RemoteOrder {
  fileprivate func request(to wanted: Playing, of film: CastFilm) -> Json {
    switch self {
    case .pause: ["type": "PAUSE"]
    case .resume: ["type": "PLAY"]
    case .skip, .stop: ["type": "SEEK", "currentTime": .number(wanted.position - film.origin)]
    }
  }
}
