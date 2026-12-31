import XCTest

final class TvTests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "tv.kroma.app")
  let remote = XCUIRemote.shared
  let shots = Shots("tv")

  func press(_ buttons: XCUIRemote.Button...) {
    for button in buttons { remote.press(button); usleep(900_000) }
  }

  func choose(_ name: String, _ steps: XCUIRemote.Button...) {
    app.terminate()
    app.launch()
    sleep(14)
    press(.down, .down, .select)
    for step in steps { press(step) }
    shots.take("at \(name)")
    press(.select)
    sleep(2)
    shots.take("message \(name)")
    press(.select)
    sleep(1)
    shots.take("chosen \(name)")
    press(.home)
    sleep(4)
    shots.take("home \(name)")
    press(.right)
    sleep(2)
    shots.take("home \(name) beside")
    press(.left)
  }

  func testIcons() {
    continueAfterFailure = true
    app.launch()
    sleep(25)
    shots.take("page")
    press(.down, .down)
    sleep(1)
    shots.take("pane")
    press(.home)
    sleep(4)
    shots.take("home first")
    choose("full", .right)
    choose("plush", .down, .right, .right)
    choose("hello", .down, .down, .right)
    app.terminate()
    app.launch()
    sleep(14)
    press(.down, .down)
    shots.take("opened again")
  }
}
