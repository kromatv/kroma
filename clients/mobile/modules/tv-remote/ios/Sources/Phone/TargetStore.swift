import Foundation
import KromaWidgets
import Security

/** Keeps the TV the remote drives where a button pressed on the locked phone finds it.
 It holds an account's token, so it stays in this app's keychain. */
enum TargetStore {
  private static let item: [CFString: Any] = [
    kSecClass: kSecClassGenericPassword,
    kSecAttrService: "tv.kroma.remote",
    kSecAttrAccount: "target",
  ]

  static func read() -> TvTarget? {
    let query = item.merging([kSecReturnData: true, kSecMatchLimit: kSecMatchLimitOne]) { $1 }
    var found: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess, let data = found as? Data else {
      return nil
    }
    return try? JSONDecoder().decode(TvTarget.self, from: data)
  }

  static func keep(_ target: Data?) throws {
    SecItemDelete(item as CFDictionary)
    guard let target else {
      return
    }
    let kept = [kSecValueData: target, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly] as [CFString: Any]
    let status = SecItemAdd(item.merging(kept) { $1 } as CFDictionary, nil)
    guard status == errSecSuccess else {
      throw SharedKeychainError(status: status)
    }
  }
}
