import ExpoModulesCore
import KromaWidgets
import Security

/**
 Keeps the keys a sealed notification is opened with where the notification
 service extension, which runs while the app is closed, reads them.
 */
public class PushSealModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PushSeal")

    Function("fillRandom") { (bytes: Uint8Array) throws in
      let status = SecRandomCopyBytes(kSecRandomDefault, bytes.byteLength, bytes.rawPointer)
      guard status == errSecSuccess else {
        throw SharedKeychainError(status: status)
      }
    }

    AsyncFunction("read") { () -> String? in
      SharedKeychain.push.read(account: SharedKeychain.pushKeys)
        .flatMap { String(data: $0, encoding: .utf8) }
    }

    AsyncFunction("write") { (text: String) throws in
      try SharedKeychain.push.write(Data(text.utf8), account: SharedKeychain.pushKeys)
    }
  }
}
