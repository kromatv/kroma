import Foundation
import Testing

@testable import KromaWidgetsCore

struct ConformanceCase: Decodable, Sendable, CustomTestStringConvertible {
  let name: String
  let template: FamilyTemplate
  let data: JSONValue
  let expected: JSONValue

  var testDescription: String { name }

  static func all() throws -> [ConformanceCase] {
    try JSONDecoder().decode([ConformanceCase].self, from: Fixtures.conformance("resolve.json"))
  }
}

@Suite("resolve")
struct ResolveConformanceTests {
  @Test("the shared cases are found on disk")
  func sharedCasesAreFound() throws {
    let cases = try ConformanceCase.all()

    #expect(cases.count >= 13)
  }

  @Test("each shared case resolves as the TypeScript reference does", arguments: try ConformanceCase.all())
  func resolvesLikeTheReference(_ conformance: ConformanceCase) throws {
    let resolved = conformance.template.resolve(conformance.data)

    let json = try JSONDecoder().decode(JSONValue.self, from: JSONEncoder().encode(resolved))

    #expect(json == conformance.expected)
  }

  @Test("a fractional number bound to text is printed as JavaScript prints it")
  func printsAFractionLikeJavaScript() throws {
    let template = try JSONDecoder().decode(
      FamilyTemplate.self,
      from: Fixtures.json(#"{"content":{"type":"text","role":"detail","value":{"bind":"n"}}}"#)
    )

    let resolved = template.resolve(.object(["n": .number(2.5)]))

    #expect(resolved.content == .text(TextNode(role: .detail, value: "2.5")))
  }
}
