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

  func dress(_ look: String) {
    XCUIDevice.shared.press(.home)
    sleep(1)
    system.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.62)).press(forDuration: 2)
    sleep(1)
    let edit = system.buttons["Edit"].firstMatch
    if edit.waitForExistence(timeout: 5) { edit.tap() }
    sleep(1)
    let customize = system.buttons["Customize"].firstMatch
    if customize.waitForExistence(timeout: 5) { customize.tap() }
    sleep(2)
    let choice = system.descendants(matching: .any)[look].firstMatch
    if choice.waitForExistence(timeout: 5) { choice.tap() } else { shots.note("no \(look): \(system.debugDescription)") }
    sleep(2)
    shots.take("customize \(look)")
    system.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3)).tap()
    sleep(1)
    XCUIDevice.shared.press(.home)
    sleep(2)
  }

  func testIcons() {
    continueAfterFailure = true
    app.launch()
    sleep(15)
    shots.take("page")
    showIcon()
    shots.take("home first")
    for name in ["Full color", "Daylight", "On stage", "Eclipse", "Plush", "Hello", "Headphones"] { choose(name) }
    for look in ["Dark", "Clear", "Tinted"] {
      choose("Hello")
      dress(look)
      showIcon()
      shots.take("\(look) Hello")
      for name in ["Daylight", "Eclipse", "Grumpy"] { choose(name) }
    }
  }
}
