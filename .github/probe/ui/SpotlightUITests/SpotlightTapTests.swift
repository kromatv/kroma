import XCTest

final class SpotlightTapTests: XCTestCase {
  private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  private let spotlight = XCUIApplication(bundleIdentifier: "com.apple.Spotlight")
  private let kroma = XCUIApplication(bundleIdentifier: "tv.kroma.app")

  private func dismissKeyboardTip() {
    for app in [spotlight, springboard] {
      let tip = app.buttons["Continue"]
      if tip.exists {
        tip.tap()
      }
    }
  }

  func testTapsTheKromaResult() {
    XCUIDevice.shared.press(.home)
    sleep(2)
    springboard.swipeDown()
    sleep(2)
    dismissKeyboardTip()
    let field = spotlight.searchFields.firstMatch
    guard field.waitForExistence(timeout: 10) else {
      print("PROBE no search field\n\(spotlight.debugDescription)")
      return
    }
    field.typeText("Youkaliprobe")
    sleep(5)
    dismissKeyboardTip()
    print("PROBE hierarchy\n\(spotlight.debugDescription)")
    let named = NSPredicate(format: "label CONTAINS[c] 'youkaliprobe'")
    for query in [spotlight.cells, spotlight.buttons, spotlight.staticTexts, spotlight.otherElements] {
      let hit = query.matching(named).firstMatch
      if hit.exists && hit.isHittable {
        print("PROBE tapping type=\(hit.elementType.rawValue) label=\(hit.label)")
        hit.tap()
        break
      }
    }
    print("PROBE kroma foreground=\(kroma.wait(for: .runningForeground, timeout: 20))")
  }

  func testAcceptsTheOpenPrompt() {
    let open = springboard.buttons["Open"]
    if open.waitForExistence(timeout: 10) {
      open.tap()
      print("PROBE accepted the open prompt")
    } else {
      print("PROBE no open prompt")
    }
  }
}
