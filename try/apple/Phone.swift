import XCTest

final class PhoneTests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "tv.kroma.app")
  let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  let shots = Shots("phone")

  func showIcon() {
    XCUIDevice.shared.press(.home)
    sleep(2)
    let icon = system.icons["KROMA"].firstMatch
    for _ in 0..<4 where !icon.isHittable { system.swipeLeft(); sleep(1) }
  }

  func choose(_ name: String) {
    app.activate()
    sleep(2)
    let tile = app.descendants(matching: .any)[name].firstMatch
    guard tile.waitForExistence(timeout: 20) else { return shots.note("no tile \(name)") }
    tile.tap()
    sleep(2)
    shots.take("message \(name)")
    for owner in [system, app] {
      let button = owner.alerts.buttons.firstMatch
      if button.exists {
        shots.note("alert \(name): \(owner.alerts.firstMatch.label) / \(button.label)")
        button.tap()
        break
      }
    }
    sleep(2)
    shots.take("page \(name)")
    showIcon()
    shots.take("home \(name)")
  }

  func testIcons() {
    continueAfterFailure = true
    app.launch()
    sleep(20)
    shots.take("page")
    shots.note(app.debugDescription)
    showIcon()
    shots.take("home first")
    for name in ["Full color", "Hello", "On stage", "Grumpy", "Plush"] { choose(name) }
    XCUIDevice.shared.appearance = .dark
    sleep(2)
    shots.take("home Plush dark")
    for name in ["In love", "Headphones", "Light and beams"] { choose(name) }
    app.terminate()
    app.launch()
    sleep(12)
    shots.take("opened again")
    choose("Original")
    XCUIDevice.shared.appearance = .light
    sleep(2)
    shots.take("home Original light")
  }
}
