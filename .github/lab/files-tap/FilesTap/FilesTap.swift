import XCTest

final class FilesTap: XCTestCase {
  private let out = ProcessInfo.processInfo.environment["LAB_OUT"] ?? "/tmp/lab-out"

  private func shot(_ name: String) {
    let png = XCUIScreen.main.screenshot().pngRepresentation
    try? png.write(to: URL(fileURLWithPath: "\(out)/6-files-\(name).png"))
  }

  private func dump(_ app: XCUIApplication, _ name: String) {
    try? app.debugDescription.write(toFile: "\(out)/6-files-\(name).txt", atomically: true, encoding: .utf8)
  }

  private func tap(_ app: XCUIApplication, _ words: String, timeout: TimeInterval = 8) -> Bool {
    let said = NSPredicate(format: "label BEGINSWITH[c] %@", words)
    for kind in [XCUIElement.ElementType.cell, .button, .staticText] {
      let found = app.descendants(matching: kind).matching(said).firstMatch
      if found.waitForExistence(timeout: timeout / 3), found.isHittable {
        found.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: kind == .cell ? 0.25 : 0.5)).tap()
        print("LAB tapped \(words)")
        return true
      }
    }
    print("LAB nothing says \(words)")
    return false
  }

  func testAFilmOpensFromFiles() throws {
    let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    let refuse = board.alerts.buttons.firstMatch
    if refuse.waitForExistence(timeout: 2) { print("LAB alert \(refuse.label)"); refuse.tap() }
    let files = XCUIApplication(bundleIdentifier: "com.apple.DocumentsApp")
    files.launch()
    sleep(4)
    shot("1-open"); dump(files, "1-open")
    if !tap(files, "On My iPhone") {
      _ = tap(files, "Browse"); sleep(1); _ = tap(files, "Browse"); sleep(1)
      shot("2-browse"); dump(files, "2-browse")
      _ = tap(files, "On My iPhone")
    }
    sleep(2)
    _ = tap(files, "KROMA")
    sleep(8)
    shot("3-folder"); dump(files, "3-folder")
    guard tap(files, "Heat") else { return XCTFail("no Heat in Files") }
    let kroma = XCUIApplication(bundleIdentifier: "tv.kroma.app")
    let opened = kroma.wait(for: .runningForeground, timeout: 12)
    print("LAB KROMA in front after the tap: \(opened)")
    sleep(3); shot("4-tapped"); dump(files, "4-tapped")
    if !opened {
      let share = NSPredicate(format: "label CONTAINS[c] 'KROMA'")
      let open = files.buttons.matching(share).firstMatch
      if open.waitForExistence(timeout: 3) { open.tap(); print("LAB pressed \(open.label)") }
    }
    sleep(8); shot("5-later"); sleep(3); shot("6-later-still")
    print("LAB KROMA state at the end: \(kroma.state.rawValue)")
  }
}
