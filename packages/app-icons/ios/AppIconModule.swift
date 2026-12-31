import ExpoModulesCore
import UIKit

public class AppIconModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AppIcon")

    Constant("canChange") {
      !ProcessInfo.processInfo.isiOSAppOnMac
    }

    AsyncFunction("read") { () -> String? in
      UIApplication.shared.alternateIconName
    }.runOnQueue(.main)

    AsyncFunction("show") { (icon: String?, promise: Promise) in
      UIApplication.shared.setAlternateIconName(icon) { error in
        if let error {
          promise.reject(error)
        } else {
          promise.resolve()
        }
      }
    }.runOnQueue(.main)
  }
}
