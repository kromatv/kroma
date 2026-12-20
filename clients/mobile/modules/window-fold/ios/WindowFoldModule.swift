import ExpoModulesCore
import UIKit

public class WindowFoldModule: Module {
  private let lock = NSLock()
  private var latest: [String: Double]?
  private var watcher: FoldWatcher?

  public func definition() -> ModuleDefinition {
    Name("WindowFold")

    Events("onChange")

    Function("current") { () -> [String: Double]? in
      self.lock.lock()
      defer { self.lock.unlock() }
      return self.latest
    }

    OnStartObserving {
      DispatchQueue.main.async { self.watch() }
    }

    OnStopObserving {
      DispatchQueue.main.async { self.unwatch() }
    }
  }

  private func watch() {
    guard watcher == nil, let window = Self.keyWindow() else {
      return
    }
    let watcher = FoldWatcher { [weak self] fold in
      self?.publish(fold)
    }
    self.watcher = watcher
    watcher.attach(to: window)
  }

  private func unwatch() {
    watcher?.removeFromSuperview()
    watcher = nil
    publish(nil)
  }

  private func publish(_ fold: CGRect?) {
    let band = fold.map { Self.band($0) }
    lock.lock()
    latest = band
    lock.unlock()
    sendEvent("onChange", ["fold": band])
  }

  private static func band(_ rect: CGRect) -> [String: Double] {
    [
      "x": Double(rect.origin.x),
      "y": Double(rect.origin.y),
      "width": Double(rect.size.width),
      "height": Double(rect.size.height),
    ]
  }

  private static func keyWindow() -> UIWindow? {
    let windows = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap(\.windows)
    return windows.first(where: \.isKeyWindow) ?? windows.first
  }
}
