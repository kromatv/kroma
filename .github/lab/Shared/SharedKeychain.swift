import Foundation
import Security

public struct SharedKeychainError: Error, Equatable {
  public let status: OSStatus

  public init(status: OSStatus) {
    self.status = status
  }
}

/** The items the app and one of its extensions both reach, in the keychain group
 named after them. */
public struct SharedKeychain: Sendable {
  /** What the widget extension draws. */
  public static let widgets = SharedKeychain(name: "tv.kroma.widgets")

  /** What the notification service extension opens a sealed push with. */
  public static let push = SharedKeychain(name: "tv.kroma.push")

  /** The account `push` keeps its keys under. */
  public static let pushKeys = "keys"

  private static let probe = "tv.kroma.widgets.team"

  let name: String

  public func read(account: String) -> Data? {
    guard let group = try? group() else {
      return nil
    }
    var query = item(account: account, group: group)
    query[kSecReturnData as String] = true
    query[kSecMatchLimit as String] = kSecMatchLimitOne
    var result: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess else {
      return nil
    }
    return result as? Data
  }

  public func write(_ data: Data, account: String) throws {
    let query = item(account: account, group: try group())
    let status = SecItemUpdate(query as CFDictionary, [kSecValueData as String: data] as CFDictionary)
    guard status == errSecItemNotFound else {
      return try Self.check(status)
    }
    var added = query
    added[kSecValueData as String] = data
    added[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    try Self.check(SecItemAdd(added as CFDictionary, nil))
  }

  public func removeAll() throws {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: name,
      kSecAttrAccessGroup as String: try group(),
    ]
    let status = SecItemDelete(query as CFDictionary)
    if status != errSecItemNotFound {
      try Self.check(status)
    }
  }

  func group() throws -> String {
    "\(try Self.teamPrefix()).\(name)"
  }

  private func item(account: String, group: String) -> [String: Any] {
    [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: name,
      kSecAttrAccount as String: account,
      kSecAttrAccessGroup as String: group,
    ]
  }

  private static func teamPrefix() throws -> String {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: probe,
      kSecAttrAccount as String: probe,
      kSecReturnAttributes as String: true,
    ]
    var result: CFTypeRef?
    var status = SecItemCopyMatching(query as CFDictionary, &result)
    if status == errSecItemNotFound {
      var added = query
      added[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
      status = SecItemAdd(added as CFDictionary, &result)
    }
    try check(status)
    let attributes = result as? [String: Any]
    guard let group = attributes?[kSecAttrAccessGroup as String] as? String,
      let prefix = group.split(separator: ".").first
    else {
      throw SharedKeychainError(status: errSecInternalError)
    }
    return String(prefix)
  }

  private static func check(_ status: OSStatus) throws {
    guard status == errSecSuccess else {
      throw SharedKeychainError(status: status)
    }
  }
}
