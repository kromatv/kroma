import XCTest

final class LabTests: XCTestCase {
  private let app = XCUIApplication(bundleIdentifier: "tv.kroma.app")

  private func shoot(_ name: String) {
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "/tmp/lab-shots/\(name).png"))
  }

  private func top(_ text: String) -> String {
    let found = app.staticTexts[text].firstMatch
    return found.exists ? String(format: "%.1f", Double(found.frame.minY)) : "absent"
  }

  private func drag(_ from: Double, _ to: Double) {
    let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: from))
    let end = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: to))
    start.press(forDuration: 0.05, thenDragTo: end, withVelocity: .fast, thenHoldForDuration: 0)
    sleep(2)
  }

  func testPages() {
    continueAfterFailure = true
    app.launch()
    let first = app.buttons["vide-avant"].firstMatch
    print("LAB opened \(first.waitForExistence(timeout: 90))")
    sleep(2)
    shoot("index")
    let marks = ["vide": "Aucun téléchargement", "grille": "Titre 1", "longue": "Titre 30"]
    for kind in ["vide", "grille", "longue"] {
      for when in ["avant", "apres"] {
        let name = "\(kind)-\(when)"
        app.buttons[name].firstMatch.tap()
        sleep(3)
        shoot("\(name)-1-repos")
        let mark = marks[kind]!
        print("LAB \(name) rest \(top(mark)) window \(app.frame.height)")
        for _ in 0..<(kind == "longue" ? 4 : 1) { drag(0.75, 0.25) }
        shoot("\(name)-2-pousse")
        print("LAB \(name) pushed \(top(mark))")
        let back = app.buttons["Retour"].firstMatch
        back.exists ? back.tap() : app.navigationBars.buttons.firstMatch.tap()
        sleep(2)
      }
    }
  }
}
