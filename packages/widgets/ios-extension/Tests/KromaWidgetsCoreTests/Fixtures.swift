import Foundation

enum Fixtures {
  static let testsFolder = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
  static let packageFolder = testsFolder.deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

  static func conformance(_ name: String) throws -> Data {
    try Data(contentsOf: packageFolder.appendingPathComponent("conformance").appendingPathComponent(name))
  }

  static func sampleBundle() throws -> Data {
    try conformance("bundle.json")
  }

  static func json(_ text: String) -> Data {
    Data(text.utf8)
  }
}
