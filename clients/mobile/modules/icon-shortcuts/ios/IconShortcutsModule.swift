import ExpoModulesCore
import UIKit

public class IconShortcutsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("IconShortcuts")

    Events("onPress")

    OnStartObserving {
      PressedShortcut.shared.listen { [weak self] in
        self?.sendEvent("onPress")
      }
    }

    OnStopObserving {
      PressedShortcut.shared.listen(nil)
    }

    AsyncFunction("set") { (shortcuts: [IconShortcut]) in
      UIApplication.shared.shortcutItems = shortcuts.map(\.item)
    }.runOnQueue(.main)

    Function("takePressed") { () -> String? in
      PressedShortcut.shared.take()
    }
  }
}
