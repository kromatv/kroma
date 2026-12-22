import Foundation
import WidgetKit

enum WidgetStoreError: Error, Equatable {
  case badKind(String)
  case badData(String)
  case badImageURL(String)
  case badFileName(String)
}

enum WidgetStore {
  private static let kindPrefix = "tv.kroma.widget."

  static func publish(kind: String, json: String, images: [WidgetPayloadImage]) throws {
    guard isKind(kind) else {
      throw WidgetStoreError.badKind(kind)
    }
    guard (try? JSONSerialization.jsonObject(with: Data(json.utf8))) is [String: Any] else {
      throw WidgetStoreError.badData(kind)
    }
    try images.forEach(check)
    let payload = try JSONEncoder().encode(WidgetPayload(data: json, images: images))
    try SharedKeychain.widgets.write(payload, account: kind)
    WidgetCenter.shared.reloadTimelines(ofKind: kindPrefix + kind)
  }

  static func clear() throws {
    try SharedKeychain.widgets.removeAll()
    WidgetCenter.shared.reloadAllTimelines()
  }

  private static func isKind(_ kind: String) -> Bool {
    kind.range(of: "^[a-z][a-z0-9-]*$", options: .regularExpression) != nil
  }

  private static func check(_ image: WidgetPayloadImage) throws {
    guard WidgetPayloadImage.isWebURL(image.url) else {
      throw WidgetStoreError.badImageURL(image.url)
    }
    guard WidgetPayloadImage.isFileName(image.file) else {
      throw WidgetStoreError.badFileName(image.file)
    }
  }
}
