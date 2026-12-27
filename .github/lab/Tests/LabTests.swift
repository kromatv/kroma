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

  private func words(_ when: String) {
    let texts = springboard.staticTexts.allElementsBoundByIndex.prefix(40).map(\.label).filter { $0.contains("Encore") || $0.contains("/s") }
    say("\(when) reads \(texts)")
  }

  private func locked(_ name: String) {
    lock()
    shoot("\(name)-lock")
    words("\(name)-lock")
  }

  func testActivities() {
    app.launch()
    scene("several")
    allow()
    expand()
    press("Pause", then: "Reprendre", "paused-expanded")
    XCUIDevice.shared.press(.home)
    sleep(2)
    shoot("paused-compact")
    locked("paused")
    press("Reprendre", then: "Pause", "several-lock")
    unlock()
    scene("crawl")
    words("crawl-expanded")
    XCUIDevice.shared.press(.home)
    sleep(130)
    expand()
    shoot("crawl-later-expanded")
    words("crawl two minutes later")
    XCUIDevice.shared.press(.home)
    locked("crawl")
    unlock()
    run("beside")
    XCUIDevice.shared.press(.home)
    sleep(4)
    shoot("beside-compact")
    lock()
    shoot("beside-lock")
    unlock()
    run("end")
    scene("hours")
    words("hours-expanded")
    XCUIDevice.shared.press(.home)
    locked("hours")
    unlock()
    run("broken")
    XCUIDevice.shared.press(.home)
    sleep(8)
    expand()
    shoot("broken-expanded")
    run("slow")
    XCUIDevice.shared.press(.home)
    sleep(12)
    expand()
    shoot("slow-expanded")
    XCUIDevice.shared.press(.home)
    scene("measuring")
    XCUIDevice.shared.press(.home)
    run("done")
    locked("done")
    unlock()
    run("end")
  }

  func testRemote() {
    app.launch()
    scene("cast")
    allow()
    expand()
    press("Pause", then: "Lecture", "cast-paused-expanded")
    XCUIDevice.shared.press(.home)
    sleep(2)
    shoot("cast-paused-compact")
    locked("cast-paused")
    press("Lecture", then: "Pause", "cast-lock")
    press("Avancer de 10 s", "cast-forward-lock")
    press("Arrêter la diffusion", "cast-stopped-lock")
    unlock()
  }
}
