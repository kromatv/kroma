import XCTest

final class FilesTap: XCTestCase {
  private let out = ProcessInfo.processInfo.environment["LAB_OUT"] ?? "/tmp/lab-out"

  private func shot(_ name: String) {
    let png = XCUIScreen.main.screenshot().pngRepresentation
    try? png.write(to: URL(fileURLWithPath: "\(out)/\(name).png"))
  }

  private func dump(_ app: XCUIApplication, _ name: String) {
    try? app.debugDescription.write(toFile: "\(out)/\(name).txt", atomically: true, encoding: .utf8)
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

  private var step: String { ProcessInfo.processInfo.environment["LAB_STEP"] ?? "x" }

  func testByHand() throws {
    let kroma = XCUIApplication(bundleIdentifier: "tv.kroma.app")
    kroma.activate()
    shot("\(step)-1"); dump(kroma, "\(step)-1")
    guard tap(kroma, "Go to downloads") else { return XCTFail("no notice") }
    sleep(3); shot("\(step)-2")
    let row = kroma.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Heat'")).firstMatch
    guard row.waitForExistence(timeout: 5) else { dump(kroma, "\(step)-2"); return XCTFail("no Heat in Downloads") }
    row.tap()
    sleep(6); shot("\(step)-3"); dump(kroma, "\(step)-3")
  }

  func testFilesHoldsThem() throws {
    let files = XCUIApplication(bundleIdentifier: "com.apple.DocumentsApp")
    let kroma = XCUIApplication(bundleIdentifier: "tv.kroma.app")
    files.activate(); sleep(2)
    let heat = files.cells.matching(NSPredicate(format: "label BEGINSWITH 'Heat' OR identifier BEGINSWITH 'Heat'")).firstMatch
    if !heat.waitForExistence(timeout: 4) {
      _ = tap(files, "Browse"); sleep(1); _ = tap(files, "Browse"); sleep(1)
      _ = tap(files, "On My iPhone"); sleep(2)
      let folder = files.cells.matching(NSPredicate(format: "label BEGINSWITH 'KROMA'")).firstMatch
      for turn in 1...3 where !heat.exists && folder.exists {
        turn == 2 ? folder.doubleTap() : folder.tap()
        sleep(4); print("LAB folder tapped, turn \(turn), Heat \(heat.exists)")
      }
      if !heat.exists && folder.exists {
        folder.press(forDuration: 1.5); sleep(2); shot("\(step)-menu"); dump(files, "\(step)-menu")
        _ = tap(files, "Open")
        sleep(3)
      }
    }
    sleep(6); shot("\(step)-1"); dump(files, "\(step)-1")
    guard heat.exists else { return XCTFail("no Heat in Files") }
    heat.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3)).tap()
    let opened = kroma.wait(for: .runningForeground, timeout: 15)
    print("LAB KROMA in front after the tap: \(opened)")
    sleep(10); shot("\(step)-2"); dump(opened ? kroma : files, "\(step)-2")
  }
}
