import Foundation

/** The TV the remote drives, as JavaScript last said it, with its name and the words
 that say a film plays there. */
struct TvTarget: Codable, Equatable, Sendable {
  let device: String
  let playingOn: String
  let kroma: KromaAddress?
  let googleCast: CastAddress?

  var television: (any Television)? {
    let wait: Wait = { try await Task.sleep(for: $0) }
    if let kroma {
      return KromaTelevision(address: kroma, web: fetched, wait: wait)
    }
    return googleCast.map { CastTelevision(address: $0, open: CastConnection.open, web: fetched, wait: wait) }
  }

  func line(for playing: Playing) -> String {
    playing.episode.map { "\($0)\u{A0}· \(device)" } ?? playingOn
  }
}

@Sendable private func fetched(_ request: URLRequest) async throws -> WebAnswer {
  let (body, response) = try await URLSession.shared.data(for: request)
  let http = response as? HTTPURLResponse
  let headers = (http?.allHeaderFields as? [String: String]) ?? [:]
  return WebAnswer(status: http?.statusCode ?? 0, headers: headers, body: body)
}
