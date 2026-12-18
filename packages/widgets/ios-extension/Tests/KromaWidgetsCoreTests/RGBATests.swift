import Testing

@testable import KromaWidgetsCore

@Suite("css colours")
struct RGBATests {
  @Test("reads six hex digits as an opaque colour")
  func readsOpaqueHex() {
    #expect(RGBA(css: "#F4B642") == RGBA(red: 244 / 255, green: 182 / 255, blue: 66 / 255, alpha: 1))
  }

  @Test("reads eight hex digits with the alpha last")
  func readsHexWithAlpha() {
    #expect(RGBA(css: "#0a0a0c80") == RGBA(red: 10 / 255, green: 10 / 255, blue: 12 / 255, alpha: 128 / 255))
  }

  @Test("reads rgba with spaces after the commas")
  func readsRGBA() {
    #expect(RGBA(css: "rgba(244, 243, 240, 0.62)") == RGBA(red: 244 / 255, green: 243 / 255, blue: 240 / 255, alpha: 0.62))
  }

  @Test("refuses anything else", arguments: ["red", "#FFF", "#GGGGGG", "#+FFFFF", "rgba(1, 2, 3)", "rgb(1, 2, 3)", ""])
  func refusesOtherSpellings(_ css: String) {
    #expect(RGBA(css: css) == nil)
  }
}
