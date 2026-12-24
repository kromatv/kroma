import Foundation

/// The target of the last shortcut pressed, kept until JavaScript takes it: the
/// press that launches the app arrives before any JavaScript runs.
final class PressedShortcut {
  static let shared = PressedShortcut()

  private let lock = NSLock()
  private var target: String?
  private var onPress: (() -> Void)?

  func listen(_ onPress: (() -> Void)?) {
    lock.withLock { self.onPress = onPress }
  }

  func press(_ target: String) {
    let onPress = lock.withLock {
      self.target = target
      return self.onPress
    }
    onPress?()
  }

  func take() -> String? {
    lock.withLock {
      defer { target = nil }
      return target
    }
  }
}
