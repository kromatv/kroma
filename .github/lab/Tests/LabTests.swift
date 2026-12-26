import XCTest

final class LabTests: XCTestCase {
  private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  private let app = XCUIApplication()

  override func setUp() {
    continueAfterFailure = true
  }

  private func shoot(_ name: String) {
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "/tmp/lab-shots/\(name).png"))
  }

  private func say(_ text: String) {
    print("LAB \(Date().formatted(.iso8601.time(includingFractionalSeconds: true))) \(text)")
  }

  /// Presses `button` and says after how long `next` stands there.
  @discardableResult
  private func press(_ button: String, then next: String? = nil, _ name: String? = nil) -> Bool {
    let found = springboard.buttons[button].firstMatch
    guard found.waitForExistence(timeout: 5) else {
      say("no button \(button)")
      return false
    }
    found.tap()
    let from = Date()
    say("pressed \(button)")
    if let next {
      let seen = springboard.buttons[next].firstMatch.waitForExistence(timeout: 30)
      say("\(next) \(seen ? "seen" : "NOT seen") after \(Date().timeIntervalSince(from))")
    } else {
      sleep(4)
    }
    if let name {
      sleep(1)
      shoot(name)
    }
    return true
  }

  private func lock() {
    XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton"))
    sleep(2)
    XCUIDevice.shared.press(.home)
    sleep(3)
  }

  private func unlock() {
    XCUIDevice.shared.press(.home)
    sleep(2)
    springboard.swipeUp()
    sleep(1)
    XCUIDevice.shared.press(.home)
    sleep(1)
  }

  private func expand() {
    springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.025)).press(forDuration: 1.2)
    sleep(2)
  }

  private func run(_ name: String) {
    app.activate()
    sleep(1)
    app.buttons[name].tap()
    let said = app.staticTexts["said"]
    let isDone = NSPredicate(format: "label == 'shown' OR label == 'ended' OR label BEGINSWITH 'refused'")
    let done = XCTNSPredicateExpectation(predicate: isDone, object: said)
    _ = XCTWaiter.wait(for: [done], timeout: 40)
    say("\(name): \(said.label) presses \(app.staticTexts["presses"].label)")
  }

  private func scene(_ name: String) {
    run(name)
    XCUIDevice.shared.press(.home)
    sleep(3)
    shoot("\(name)-compact")
    expand()
    shoot("\(name)-expanded")
  }

  private func allow() {
    XCUIDevice.shared.press(.home)
    lock()
    press("Allow", "allowed-lock")
    unlock()
  }

  func testActivities() {
    app.launch()
    scene("several")
    allow()
    expand()
    press("Pause", then: "Reprendre", "paused-expanded")
    press("Reprendre", then: "Pause", "resumed-expanded")
    XCUIDevice.shared.press(.home)
    sleep(2)
    lock()
    press("Pause", then: "Reprendre", "paused-lock")
    unlock()
    sleep(1)
    shoot("paused-compact")
    scene("measuring")
    XCUIDevice.shared.press(.home)
    run("short")
    XCUIDevice.shared.press(.home)
    sleep(2)
    lock()
    shoot("short-lock")
    sleep(50)
    lock()
    shoot("stale-lock")
    unlock()
    run("done")
    lock()
    shoot("done-lock")
    unlock()
    run("end")
  }

  func testRemote() {
    app.launch()
    scene("cast")
    allow()
    expand()
    press("Avancer de 10 s", "cast-forward-expanded")
    press("Pause", then: "Lecture", "cast-paused-expanded")
    XCUIDevice.shared.press(.home)
    sleep(2)
    shoot("cast-paused-compact")
    app.terminate()
    sleep(2)
    lock()
    shoot("cast-paused-lock")
    press("Lecture", then: "Pause", "cast-closed-app-resumed-lock")
    press("Reculer de 10 s", "cast-closed-app-back-lock")
    press("Arrêter la diffusion", "cast-stopped-lock")
    unlock()
    scene("kroma")
    XCUIDevice.shared.press(.home)
    lock()
    shoot("kroma-lock")
    press("Pause", then: "Lecture", "kroma-paused-lock")
    press("Lecture", then: "Pause", "kroma-next-episode-lock")
    press("Arrêter la diffusion", "kroma-stopped-lock")
    unlock()
  }
}
