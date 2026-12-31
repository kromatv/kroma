import XCTest

final class Shots {
  private var count = 0
  private let kind: String
  init(_ kind: String) { self.kind = kind }

  func take(_ name: String) {
    count += 1
    let file = String(format: "/tmp/shots/%@-%02d-%@.png", kind, count, name.replacingOccurrences(of: " ", with: "-"))
    let picture = XCUIScreen.main.screenshot().pngRepresentation
    do { try picture.write(to: URL(fileURLWithPath: file)) } catch { print("SHOT \(name): \(error)") }
  }

  func note(_ text: String) { print("NOTE \(text)") }
}
