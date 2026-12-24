import XCTest

final class IconTests: XCTestCase {
  private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  private let kroma = XCUIApplication(bundleIdentifier: "tv.kroma.app")

  override func setUp() {
    continueAfterFailure = true
  }

  private func shoot(_ name: String) {
    let picture = XCUIScreen.main.screenshot()
    let kept = XCTAttachment(screenshot: picture)
    kept.name = name
    kept.lifetime = .keepAlways
    add(kept)
    do {
      try picture.pngRepresentation.write(to: URL(fileURLWithPath: "/tmp/lab-shots/\(name).png"))
    } catch {
      print("LAB no file for \(name): \(error)")
    }
  }

  private func openMenu(_ name: String) -> Bool {
    XCUIDevice.shared.press(.home)
    sleep(2)
    let icon = springboard.icons["KROMA"].firstMatch
    for _ in 0..<4 where !(icon.exists && icon.isHittable) {
      springboard.swipeLeft()
      sleep(1)
    }
    guard icon.exists else {
      print("LAB no icon\n\(springboard.debugDescription)")
      return false
    }
    icon.press(forDuration: 1.2)
    sleep(2)
    shoot("menu-\(name)")
    print("LAB menu \(name): \(springboard.buttons.allElementsBoundByIndex.filter(\.isHittable).map(\.label))")
    return true
  }

  private func page() -> String {
    let title = kroma.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'page '")).firstMatch
    _ = title.waitForExistence(timeout: 20)
    return title.exists ? title.label : "none"
  }

  private func press(_ label: String, as name: String) {
    guard openMenu(name) else { return }
    let line = springboard.buttons.matching(NSPredicate(format: "label CONTAINS %@", label)).firstMatch
    guard line.exists else {
      print("LAB \(name): no line \(label)\n\(springboard.debugDescription)")
      return
    }
    line.tap()
    let front = kroma.wait(for: .runningForeground, timeout: 30)
    sleep(4)
    shoot("after-\(name)")
    let pages = kroma.staticTexts.allElementsBoundByIndex.filter(\.isHittable).map(\.label)
    print("LAB \(name): foreground=\(front) \(page()) \(pages)")
  }

  func testShortcuts() {
    kroma.launch()
    sleep(8)
    print("LAB first launch \(page())")
    shoot("first")
    press("Search", as: "warm-search")
    press("Downloads", as: "warm-downloads")
    press("My list", as: "warm-mylist")
    press("Resume", as: "warm-resume")
    for (label, name) in [("Downloads", "cold-downloads"), ("Search", "cold-search"), ("Resume", "cold-resume"), ("My list", "cold-mylist")] {
      kroma.terminate()
      sleep(2)
      press(label, as: name)
    }
    kroma.terminate()
    sleep(2)
    kroma.launch()
    sleep(6)
    print("LAB plain launch \(page())")
  }
}
