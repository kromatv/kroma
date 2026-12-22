import CryptoKit
import Foundation
import UserNotifications

/** The text a KROMA server sealed for this phone, `v1.<key id>.<nonce, ciphertext and tag>`. */
struct SealedPush {
  private static let version = "v1"

  private let keyId: String
  private let box: Data

  init?(_ text: String) {
    let parts = text.components(separatedBy: ".")
    guard parts.count == 3, parts[0] == Self.version, let box = Data(base64url: parts[2]) else {
      return nil
    }
    keyId = parts[1]
    self.box = box
  }

  /** The notification inside, opened with whichever of the keys the app kept it names. */
  func opened(with keys: Data) -> [String: Any]? {
    guard
      let kept = try? JSONDecoder().decode([KeptKey].self, from: keys),
      let key = kept.first(where: { $0.id == keyId }).flatMap({ Data(base64url: $0.key) }),
      let sealed = try? AES.GCM.SealedBox(combined: box),
      let json = try? AES.GCM.open(
        sealed, using: SymmetricKey(data: key), authenticating: Data("\(Self.version).\(keyId)".utf8))
    else {
      return nil
    }
    return try? JSONSerialization.jsonObject(with: json) as? [String: Any]
  }
}

private struct KeptKey: Decodable {
  let id: String
  let key: String
}

extension Data {
  fileprivate init?(base64url text: String) {
    let standard = text.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
    self.init(base64Encoded: standard + String(repeating: "=", count: (4 - standard.count % 4) % 4))
  }
}

extension UNMutableNotificationContent {
  /** Puts back what the server sealed: the words, the buttons, the grouping, and
   what the app reads on a tap. One no key opens stays as the relay sent it. */
  func unseal(with keys: Data?) {
    guard
      let text = userInfo["sealed"] as? String,
      let keys,
      let notification = SealedPush(text)?.opened(with: keys),
      let title = notification["title"] as? String
    else {
      return
    }
    self.title = title
    body = notification["body"] as? String ?? ""
    categoryIdentifier = notification["category"] as? String ?? ""
    threadIdentifier = notification["threadId"] as? String ?? ""
    userInfo["sealed"] = nil
    for (name, value) in notification
    where PropertyListSerialization.propertyList(value, isValidFor: .binary) {
      userInfo[name] = value
    }
  }
}
