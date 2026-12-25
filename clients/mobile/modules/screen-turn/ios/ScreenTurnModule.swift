import ExpoModulesCore
import UIKit

/**
 The side iOS says the phone is held on. iOS gives apps no way to read the
 rotation lock, but with the lock on it keeps saying `portrait` (see
 docs/reference/phone-rotation-lock.md).
 */
public class ScreenTurnModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ScreenTurn")

    OnCreate {
      DispatchQueue.main.async {
        UIDevice.current.beginGeneratingDeviceOrientationNotifications()
      }
    }

    OnDestroy {
      DispatchQueue.main.async {
        UIDevice.current.endGeneratingDeviceOrientationNotifications()
      }
    }

    Function("side") { () -> String? in
      Self.side(of: UIDevice.current.orientation)
    }
  }

  private static func side(of orientation: UIDeviceOrientation) -> String? {
    if orientation.isLandscape {
      return "landscape"
    }
    return orientation.isPortrait ? "portrait" : nil
  }
}
