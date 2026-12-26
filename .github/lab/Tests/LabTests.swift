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

  private func press(_ button: String) -> Bool {
    let found = springboard.buttons[button].firstMatch
    guard found.waitForExistence(timeout: 5) else {
      print("LAB no button \(button)\n\(springboard.debugDescription)")
      return false
    }
    found.tap()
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

  private func island() -> XCUICoordinate {
    springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.025))
  }

  private func scene(_ name: String) {
    app.activate()
    sleep(1)
    app.buttons[name].tap()
    sleep(3)
    print("LAB \(name): \(app.staticTexts["said"].label) presses \(app.staticTexts["presses"].label)")
    XCUIDevice.shared.press(.home)
    sleep(3)
    shoot("\(name)-compact")
    island().press(forDuration: 1.2)
    sleep(2)
    shoot("\(name)-expanded")
  }

  private func pressAndShoot(_ button: String, _ name: String) {
    if press(button) {
      sleep(3)
      shoot(name)
    }
  }

  func testRemote() {
    app.launch()
    scene("cast")
    pressAndShoot("Avancer de 10 s", "cast-forward-expanded")
    pressAndShoot("Pause", "cast-paused-expanded")
    XCUIDevice.shared.press(.home)
    sleep(2)
    shoot("cast-paused-compact")
    app.terminate()
    sleep(2)
    lock()
    shoot("cast-paused-lock")
    pressAndShoot("Lecture", "cast-closed-app-resumed-lock")
    pressAndShoot("Reculer de 10 s", "cast-closed-app-back-lock")
    pressAndShoot("Arrêter la diffusion", "cast-stopped-lock")
    unlock()
    scene("kroma")
    XCUIDevice.shared.press(.home)
    lock()
    shoot("kroma-lock")
    pressAndShoot("Pause", "kroma-paused-lock")
    pressAndShoot("Lecture", "kroma-next-episode-lock")
    pressAndShoot("Arrêter la diffusion", "kroma-stopped-lock")
    unlock()
  }

  func testActivities() {
    app.launch()
    scene("several")
    if press("Pause") {
      sleep(3)
      shoot("paused-expanded")
    }
    XCUIDevice.shared.press(.home)
    sleep(2)
    shoot("paused-compact")
    lock()
    shoot("paused-lock")
    if press("Reprendre") {
      sleep(3)
      shoot("resumed-lock")
    }
    unlock()
    scene("measuring")
    XCUIDevice.shared.press(.home)
    scene("short")
    XCUIDevice.shared.press(.home)
    lock()
    shoot("short-lock")
    sleep(45)
    lock()
    shoot("stale-lock")
    unlock()
    scene("several")
    XCUIDevice.shared.press(.home)
    app.activate()
    app.buttons["done"].tap()
    sleep(2)
    lock()
    shoot("done-lock")
    unlock()
    app.activate()
    print("LAB end: presses \(app.staticTexts["presses"].label)")
  }
}
