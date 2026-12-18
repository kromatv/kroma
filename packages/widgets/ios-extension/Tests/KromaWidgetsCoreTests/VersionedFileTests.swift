import Foundation
import Testing

@testable import KromaWidgetsCore

@Suite("versioned files")
struct VersionedFileTests {
  @Test("a data file of the known version decodes")
  func decodesKnownData() throws {
    let json = #"{"version":1,"kind":"continue","updatedAt":"2026-12-18T10:00:00+01:00","data":{"n":3,"items":[]}}"#

    let file = try WidgetData.decode(Fixtures.json(json))

    #expect(file.data["n"] == .number(3))
    #expect(file.data["items"] == .array([]))
  }

  @Test("a file of an unknown version is refused before its content is read")
  func refusesUnknownVersion() {
    let json = #"{"version":2,"layout":"something new"}"#

    #expect(throws: VersionedFileError.unknownVersion(2)) {
      try TemplateBundle.decode(Fixtures.json(json))
    }
  }
}
