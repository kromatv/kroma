import Foundation
import Testing

@testable import KromaWidgetsCore

@Suite("a bundle compiled by the TypeScript side")
struct SampleBundleTests {
  @Test("decodes with every family it declares")
  func decodesEveryFamily() throws {
    let bundle = try TemplateBundle.decode(Fixtures.sampleBundle())

    let widget = try #require(bundle.widget(kind: "continue"))

    #expect(Set(widget.families.keys) == [.small, .medium, .rectangular, .circular, .inline])
    #expect(widget.gallery.name["fr"] == "Reprendre")
  }

  @Test("carries tokens for every space, radius and type role")
  func carriesEveryToken() throws {
    let tokens = try TemplateBundle.decode(Fixtures.sampleBundle()).tokens

    #expect(tokens.space(.md) == 16)
    #expect(tokens.radius(.pill) == 999)
    #expect(tokens.type[.heading].uppercase == true)
    #expect(tokens.type[.title].weight == 700)
  }

  @Test("names only colours this interpreter can read")
  func readsEveryColour() throws {
    let tokens = try TemplateBundle.decode(Fixtures.sampleBundle()).tokens

    let unreadable = tokens.colors.keys.filter { tokens.color($0) == nil }

    #expect(unreadable.isEmpty)
  }

  @Test("fills its medium family with a list, linking each item")
  func resolvesTheMediumFamily() throws {
    let bundle = try TemplateBundle.decode(Fixtures.sampleBundle())
    let medium = try #require(bundle.widget(kind: "continue")?.families[.medium])
    let item = JSONValue.object(["href": .string("kroma://item/1"), "title": .string("Dune"), "poster": .string("a.jpg")])

    let resolved = medium.resolve(.object(["label": .string("Reprendre"), "items": .array([item, item])]))

    guard case .stack(let root) = resolved.content, case .stack(let row) = root.children[1] else {
      Issue.record("the medium family does not resolve to a column holding a row")
      return
    }
    #expect(resolved.href == "kroma://home")
    #expect(row.children.count == 2)
    #expect(row.children.allSatisfy { if case .link = $0 { true } else { false } })
  }

  @Test("lists the images and texts a resolved family draws, in reading order")
  func listsImagesAndTexts() throws {
    let bundle = try TemplateBundle.decode(Fixtures.sampleBundle())
    let medium = try #require(bundle.widget(kind: "continue")?.families[.medium])
    let items = JSONValue.array([
      .object(["title": .string("Dune"), "poster": .string("a.jpg")]),
      .object(["title": .string("Arrival"), "poster": .string("b.jpg")]),
    ])

    let content = medium.resolve(.object(["label": .string("Reprendre"), "items": items])).content

    #expect(content.images.map(\.source) == ["a.jpg", "b.jpg"])
    #expect(content.texts == ["Reprendre", "Dune", "Arrival"])
  }

  @Test("draws the fallback of a when whose list is empty")
  func resolvesTheEmptyFallback() throws {
    let bundle = try TemplateBundle.decode(Fixtures.sampleBundle())
    let medium = try #require(bundle.widget(kind: "continue")?.families[.medium])

    let resolved = medium.resolve(.object(["empty": .string("Rien en cours")]))

    guard case .stack(let root) = resolved.content else {
      Issue.record("the medium family does not resolve to a column")
      return
    }
    #expect(root.children[1] == .text(TextNode(role: .subtitle, value: "Rien en cours", align: .center)))
  }
}
