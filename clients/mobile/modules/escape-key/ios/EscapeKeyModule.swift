import ExpoModulesCore
import UIKit

public class EscapeKeyModule: Module {
  public func definition() -> ModuleDefinition {
    Name("EscapeKey")

    Events("onPress")

    OnStartObserving {
      EscapeKeyTap.shared.listen { [weak self] in
        self?.sendEvent("onPress")
      }
    }

    OnStopObserving {
      EscapeKeyTap.shared.listen(nil)
    }
  }
}
