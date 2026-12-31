import XCTest

final class LookTests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "tv.kroma.app")
  let given = ProcessInfo.processInfo.environment
  var kind: String { given["KIND"] ?? "device" }
  var whole: Bool { given["WHOLE"] == "1" }
  var sides: [(String, UIDeviceOrientation)] {
    given["PAD"] == "1" ? [("landscape", .landscapeLeft), ("portrait", .portrait)] : [("portrait", .portrait)]
  }
  let words = [
    "Lecture", "Play", "Reprendre", "Resume", "Ajouter", "Add to", "Plus d'infos", "More info", "Activer le son",
    "Couper le son", "Unmute", "Mute", "Mettre le diaporama", "Pause the", "Afficher", "Titres similaires", "Similar titles",
  ]

  func take(_ name: String) {
    let file = "/tmp/shots/\(kind)-\(name).jpg"
    let picture = XCUIScreen.main.screenshot().image.jpegData(compressionQuality: 0.85)
    do { try picture?.write(to: URL(fileURLWithPath: file)) } catch { print("NOTE \(name): \(error)") }
  }

  func measure(_ name: String) {
    print("NOTE \(kind) \(name) window \(app.windows.firstMatch.frame)")
    for word in words {
      let found = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", word))
      let first = found.firstMatch
      if first.exists { print("NOTE \(kind) \(name) [\(first.label)] \(first.frame)") }
    }
  }

  func ask(_ state: String) {
    let done = expectation(description: state)
    URLSession.shared.dataTask(with: URL(string: "http://127.0.0.1:4144/__state/\(state)")!) { data, _, error in
      print("NOTE state \(state): \(data.map { String(decoding: $0, as: UTF8.self) } ?? "\(String(describing: error))")")
      done.fulfill()
    }.resume()
    wait(for: [done], timeout: 60)
  }

  func open(_ state: String, wait seconds: UInt32) {
    app.terminate()
    ask(state)
    app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR"]
    app.launch()
    sleep(seconds)
    let alert = XCUIApplication(bundleIdentifier: "com.apple.springboard").alerts.firstMatch
    if alert.exists {
      print("NOTE alert \(alert.label)")
      alert.buttons.firstMatch.tap()
      sleep(1)
    }
  }

  func similar(_ side: String) {
    guard let film = given["FILM"], let url = URL(string: "kroma://item/\(film)") else { return }
    app.open(url)
    sleep(8)
    take("\(side)-film")
    let heading = app.descendants(matching: .any).matching(NSPredicate(format: "label IN %@", ["Titres similaires", "Similar titles"])).firstMatch
    for _ in 0..<14 {
      app.swipeUp()
      usleep(700_000)
      if heading.exists && heading.frame.minY < app.frame.height * 0.35 && heading.frame.minY > 0 { break }
    }
    sleep(2)
    take("\(side)-similar")
    measure("\(side)-similar")
  }

  func testLook() {
    continueAfterFailure = true
    for (side, orientation) in sides {
      XCUIDevice.shared.orientation = orientation
      open("plain", wait: 24)
      XCUIDevice.shared.orientation = orientation
      sleep(3)
      let frames = whole && side == "landscape" ? 16 : 3
      for frame in 1...frames {
        take(String(format: "%@-home-%02d", side, frame))
        usleep(350_000)
      }
      measure("\(side)-home")
      if !whole { continue }
      open("clip", wait: 20)
      take("\(side)-clip-1")
      sleep(3)
      take("\(side)-clip-2")
      measure("\(side)-clip")
      open("resume", wait: 18)
      take("\(side)-resume-1")
      sleep(4)
      take("\(side)-resume-2")
      measure("\(side)-resume")
      ask("plain")
      similar(side)
    }
  }
}
