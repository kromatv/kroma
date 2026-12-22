import UIKit

final class EscapeKeyTap {
  static let shared = EscapeKeyTap()

  private var onEscape: (() -> Void)?
  private var tapped = false

  func listen(_ onEscape: (() -> Void)?) {
    DispatchQueue.main.async {
      self.onEscape = onEscape
      self.tap()
    }
  }

  fileprivate func saw(_ event: UIEvent) {
    guard let presses = event as? UIPressesEvent,
      presses.allPresses.contains(where: Self.isEscapeDown)
    else {
      return
    }
    onEscape?()
  }

  private static func isEscapeDown(_ press: UIPress) -> Bool {
    press.phase == .began && press.key?.keyCode == .keyboardEscape
  }

  private func tap() {
    guard !tapped,
      let own = class_getInstanceMethod(UIApplication.self, #selector(UIApplication.sendEvent(_:))),
      let seen = class_getInstanceMethod(UIApplication.self, #selector(UIApplication.km_sendEvent(_:)))
    else {
      return
    }
    tapped = true
    method_exchangeImplementations(own, seen)
  }
}

extension UIApplication {
  @objc fileprivate func km_sendEvent(_ event: UIEvent) {
    EscapeKeyTap.shared.saw(event)
    km_sendEvent(event)
  }
}
