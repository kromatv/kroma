import QuickLookThumbnailing
import UIKit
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

  func testTree() throws {
    let kroma = XCUIApplication(bundleIdentifier: "tv.kroma.app")
    dump(kroma, "\(step)-tree")
    print("LAB player on screen: \(kroma.staticTexts["Now playing"].exists)")
  }

  func testTapsHeat() throws {
    let kroma = XCUIApplication(bundleIdentifier: "tv.kroma.app")
    let row = kroma.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Heat'")).firstMatch
    guard row.waitForExistence(timeout: 8) else { dump(kroma, "\(step)"); return XCTFail("no Heat in Downloads") }
    row.tap()
    sleep(7); shot("\(step)")
    print("LAB player on screen: \(kroma.staticTexts["Now playing"].exists)")
  }

  func testPosters() throws {
    let docs = ProcessInfo.processInfo.environment["LAB_DOCS"] ?? ""
    let names = try FileManager.default.contentsOfDirectory(atPath: docs).filter { $0.hasSuffix(".kmov") }.sorted()
    for (n, name) in names.enumerated() {
      let request = QLThumbnailGenerator.Request(
        fileAt: URL(fileURLWithPath: "\(docs)/\(name)"), size: CGSize(width: 200, height: 300), scale: 2, representationTypes: .thumbnail)
      let done = expectation(description: name)
      QLThumbnailGenerator.shared.generateBestRepresentation(for: request) { drawn, error in
        if let image = drawn?.uiImage {
          print("LAB poster of \(name): \(image.size)")
          try? image.pngData()?.write(to: URL(fileURLWithPath: "\(self.out)/poster-\(n).png"))
        } else {
          print("LAB no poster of \(name): \(error.map { "\($0)" } ?? "nothing said")")
        }
        done.fulfill()
      }
      wait(for: [done], timeout: 40)
    }
  }

  func testFilesFindsHeat() throws {
    let files = XCUIApplication(bundleIdentifier: "com.apple.DocumentsApp")
    let kroma = XCUIApplication(bundleIdentifier: "tv.kroma.app")
    files.launch(); sleep(3)
    let field = files.searchFields.firstMatch
    guard field.waitForExistence(timeout: 5) else { dump(files, "\(step)-1"); return XCTFail("no search in Files") }
    field.tap(); sleep(2)
    let go = files.buttons["Continue"]
    if go.exists { go.tap(); sleep(1) }
    field.typeText("Heat"); sleep(8)
    shot("\(step)-1"); dump(files, "\(step)-1")
    let heat = files.cells.matching(NSPredicate(format: "label CONTAINS 'Heat' OR identifier CONTAINS 'Heat'")).firstMatch
    guard heat.waitForExistence(timeout: 5) else { return XCTFail("Files does not find Heat") }
    heat.tap()
    let opened = kroma.wait(for: .runningForeground, timeout: 15)
    print("LAB KROMA in front after the tap: \(opened)")
    sleep(10); shot("\(step)-2"); dump(opened ? kroma : files, "\(step)-2")
  }
}
