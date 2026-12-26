import Foundation

struct WidgetPayload: Codable, Equatable {
  let data: String
  let images: [WidgetPayloadImage]
}

struct WidgetPayloadImage: Codable, Equatable {
  let file: String
  let url: String
  let headers: [String: String]

  static func isFileName(_ name: String) -> Bool {
    !name.isEmpty && !name.hasPrefix(".") && !name.contains("/")
  }

  static func isWebURL(_ text: String) -> Bool {
    guard let scheme = URL(string: text)?.scheme else {
      return false
    }
    return scheme == "http" || scheme == "https"
  }
}
