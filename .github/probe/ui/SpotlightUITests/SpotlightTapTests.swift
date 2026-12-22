import XCTest

final class SpotlightTapTests: XCTestCase {
  func testTapsTheKromaResult() {
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    let kroma = XCUIApplication(bundleIdentifier: "tv.kroma.app")
    XCUIDevice.shared.press(.home)
    sleep(2)
    let pill = springboard.buttons["Search"]
    if pill.exists {
      pill.tap()
    } else {
      springboard.swipeDown()
    }
    let field = springboard.searchFields.firstMatch
    guard field.waitForExistence(timeout: 10) else {
      print("PROBE no search field\n\(springboard.debugDescription)")
      return
    }
    field.tap()
    field.typeText("Youkaliprobe")
    sleep(5)
    print("PROBE hierarchy\n\(springboard.debugDescription)")
    let named = NSPredicate(format: "label CONTAINS[c] 'youkaliprobe'")
    for query in [springboard.cells, springboard.buttons, springboard.staticTexts, springboard.otherElements] {
      let hit = query.matching(named).firstMatch
      if hit.exists && hit.isHittable {
        print("PROBE tapping type=\(hit.elementType.rawValue) label=\(hit.label)")
        hit.tap()
        break
      }
    }
    print("PROBE kroma foreground=\(kroma.wait(for: .runningForeground, timeout: 20))")
  }
}
