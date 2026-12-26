import Foundation

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

/** Asks a KROMA server as an account, signing it in again once its session is over. */
actor KromaSession {
  private static let patience: TimeInterval = 8

  private let address: KromaAddress
  private let web: Web
  private var token: String

  init(address: KromaAddress, web: @escaping Web) {
    self.address = address
    self.web = web
    token = address.token
  }

  func ask(_ method: String, _ path: String, _ body: Json?) async throws -> WebAnswer {
    let answer = try await web(request(method, path, body))
    guard answer.status == 401 else {
      return answer
    }
    try await signIn()
    return try await web(request(method, path, body))
  }

  private func signIn() async throws {
    let answer = try await web(request("POST", "auth/token", ["accessToken": .text(address.accessToken)]))
    guard let fresh = answer.json?["token"]?.text else {
      throw TelevisionError("the server did not take the account back: \(answer.status)")
    }
    token = fresh
  }

  private func request(_ method: String, _ path: String, _ body: Json?) throws -> URLRequest {
    guard let url = URL(string: "\(address.server)/api/\(path)") else {
      throw TelevisionError("no server at \(address.server)")
    }
    var request = URLRequest(url: url, timeoutInterval: Self.patience)
    request.httpMethod = method
    address.headers.forEach { request.setValue($0.value, forHTTPHeaderField: $0.key) }
    request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    if let body {
      request.setValue("application/json", forHTTPHeaderField: "Content-Type")
      request.httpBody = try JSONEncoder().encode(body)
    }
    return request
  }
}
