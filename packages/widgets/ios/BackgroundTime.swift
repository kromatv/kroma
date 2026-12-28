import UIKit

/** Time iOS gives the app to finish something once it has left the screen, until
 `end` or until iOS takes it back. */
@MainActor
final class BackgroundTime {
  private var task = UIBackgroundTaskIdentifier.invalid

  init() {
    task = UIApplication.shared.beginBackgroundTask { self.end() }
  }

  func end() {
    guard task != .invalid else {
      return
    }
    UIApplication.shared.endBackgroundTask(task)
    task = .invalid
  }
}
