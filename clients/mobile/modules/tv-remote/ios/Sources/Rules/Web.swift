import Foundation

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

struct WebAnswer: Sendable {
  let status: Int
  let headers: [String: String]
  let body: Data

  var json: Json? {
    try? JSONDecoder().decode(Json.self, from: body)
  }

  func header(_ name: String) -> String? {
    headers.first { $0.key.caseInsensitiveCompare(name) == .orderedSame }?.value
  }
}

typealias Web = @Sendable (URLRequest) async throws -> WebAnswer

typealias Wait = @Sendable (Duration) async throws -> Void
