import ExpoModulesCore
import UIKit

/// Hears a press on one of the app's shortcuts, whether it launched the app or
/// found it running: Expo's scene delegate forwards both here.
public final class ShortcutPressSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ _: UIApplication,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    guard let target = shortcutItem.userInfo?[IconShortcut.targetKey] as? String else {
      completionHandler(false)
      return
    }
    PressedShortcut.shared.press(target)
    completionHandler(true)
  }
}
