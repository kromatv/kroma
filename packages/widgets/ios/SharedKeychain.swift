import Foundation
import Security

struct SharedKeychainError: Error, Equatable {
  let status: OSStatus
}

enum SharedKeychain {
  static let service = "tv.kroma.widgets"

  private static let groupName = "tv.kroma.widgets"
  private static let probe = "tv.kroma.widgets.team"

  static func read(account: String) -> Data? {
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

  static func write(_ data: Data, account: String) throws {
    let query = item(account: account, group: try group())
    let status = SecItemUpdate(query as CFDictionary, [kSecValueData as String: data] as CFDictionary)
    guard status == errSecItemNotFound else {
      return try check(status)
    }
    var added = query
    added[kSecValueData as String] = data
    added[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    try check(SecItemAdd(added as CFDictionary, nil))
  }

  static func removeAll() throws {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccessGroup as String: try group(),
    ]
    let status = SecItemDelete(query as CFDictionary)
    if status != errSecItemNotFound {
      try check(status)
    }
  }

  static func group() throws -> String {
    "\(try teamPrefix()).\(groupName)"
  }

  private static func item(account: String, group: String) -> [String: Any] {
    [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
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
