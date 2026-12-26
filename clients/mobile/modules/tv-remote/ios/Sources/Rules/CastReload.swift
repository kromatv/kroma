import Foundation

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

/** Builds the order that plays the same film from another second of it, over a new
 stream: the server ends the one of a TV that asked for nothing for a while. */
struct CastReload {
  private static let attempts = 4
  private static let notWrittenYet = 503

  let film: CastFilm
  let web: Web
  let wait: Wait

  func request(to wanted: Playing) async throws -> Json {
    guard var media = film.media, let url = media.address.flatMap({ Self.anchored($0, at: wanted.position) }) else {
      throw TelevisionError("the TV does not say what it plays")
    }
    let origin = try await start(of: url) ?? wanted.position.rounded()
    media["contentId"] = .text(url.absoluteString)
    media["contentUrl"] = .text(url.absoluteString)
    media["tracks"] = nil
    media["duration"] = wanted.total.map { .number(max(0, $0 - origin)) }
    media["customData"]?["originSec"] = .number(origin)
    return [
      "type": "LOAD", "autoplay": .bool(wanted.runs), "currentTime": .number(max(0, wanted.position - origin)),
      "customData": media["customData"] ?? .null, "media": media,
    ]
  }

  /** `address` with the second its stream starts at replaced, nil when it is none of KROMA's. */
  static func anchored(_ address: String, at second: Double) -> URL? {
    guard var parts = URLComponents(string: address) else {
      return nil
    }
    var path = parts.percentEncodedPath.components(separatedBy: "/")
    guard let hls = path.firstIndex(of: "hls"), path.indices.contains(hls + 2) else {
      return nil
    }
    path[hls + 2] = String(Int(second.rounded()))
    parts.percentEncodedPath = path.joined(separator: "/")
    return parts.url
  }

  private func start(of master: URL) async throws -> Double? {
    var answer = try await web(URLRequest(url: master))
    for attempt in 1..<Self.attempts where answer.status == Self.notWrittenYet {
      try await wait(.milliseconds(500 * attempt))
      answer = try await web(URLRequest(url: master))
    }
    guard answer.status == 200 else {
      throw TelevisionError("the server did not start the film again: \(answer.status)")
    }
    return answer.header("X-Hls-Start").flatMap(Double.init)
  }
}

extension Json {
  fileprivate var address: String? {
    self["contentUrl"]?.text ?? self["contentId"]?.text
  }
}
