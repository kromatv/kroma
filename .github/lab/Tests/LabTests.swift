import XCTest

final class LabTests: XCTestCase {
  private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  private let app = XCUIApplication()
  private let hotspot = XCUIApplication(bundleIdentifier: "dev.lab.Beside")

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
    lock()
    for answer in ["Always Allow", "Allow"] {
      let button = springboard.buttons[answer].firstMatch
      if button.waitForExistence(timeout: 1) {
        button.tap()
        say("answered \(answer)")
        sleep(2)
        break
      }
    }
    unlock()
  }

  private func words(_ when: String) {
    let lines = springboard.debugDescription.split(separator: "\n").filter { $0.contains("Encore") || $0.contains("o/s") }
    say("\(when) reads \(lines.map { $0.trimmingCharacters(in: .whitespaces) })")
  }

  private func locked(_ name: String) {
    lock()
    let always = springboard.buttons["Always Allow"].firstMatch
    if always.waitForExistence(timeout: 1) {
      always.tap()
      sleep(2)
    }
    shoot("\(name)-lock")
    words("\(name)-lock")
  }

  private func home() {
    XCUIDevice.shared.press(.home)
    sleep(2)
  }

  private func quick(_ button: String, _ name: String) {
    let found = springboard.buttons[button].firstMatch
    guard found.waitForExistence(timeout: 5) else {
      say("no button \(button) for \(name)")
      shoot("\(name)-missing")
      return
    }
    found.tap()
    sleep(3)
    shoot(name)
    say("pressed \(button) for \(name)")
  }

  private func fresh() {
    app.launch()
    run("end")
  }

  private func share(_ button: String) {
    hotspot.activate()
    sleep(1)
    hotspot.buttons[button].tap()
    sleep(2)
    say("hotspot \(button): \(hotspot.staticTexts["said"].label)")
  }

  private func beside(_ name: String) {
    run(name)
    home()
    sleep(3)
    shoot("\(name)-minimal")
  }

  func test1Several() {
    fresh()
    scene("several")
    sleep(5)
    locked("several")
    quick("Pause", "paused-lock")
    quick("Reprendre", "resumed-lock")
    unlock()
  }

  func test2Crawl() {
    fresh()
    scene("crawl")
    sleep(5)
    locked("crawl")
    unlock()
  }

  func test3Hours() {
    fresh()
    scene("hours")
    sleep(5)
    locked("hours")
    unlock()
  }

  func test4Remote() {
    fresh()
    scene("cast")
    sleep(5)
    locked("cast")
    quick("Pause", "cast-paused-lock")
    quick("Lecture", "cast-again-lock")
    quick("Arrêter la diffusion", "cast-stopped-lock")
    unlock()
  }

  func test5Hour() {
    fresh()
    run("hour")
    home()
    sleep(20)
    expand()
    shoot("hour-expanded")
    sleep(5)
    locked("hour")
    unlock()
  }

  func test6Beside() {
    fresh()
    share("share")
    beside("crawl")
    beside("several")
    run("end")
    beside("cast")
    share("end")
  }

  func test7Done() {
    fresh()
    run("several")
    sleep(3)
    run("done")
    locked("done")
    unlock()
  }
}
