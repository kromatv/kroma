import OSLog
import SwiftUI

private let log = Logger(subsystem: "lab", category: "lab")

typealias Said = KromaActivityAttributes.ContentState

private let labels = [
  "pause": "Pause", "resume": "Reprendre", "timeLeft": "Encore {time}", "late": "Calcul du temps restant",
]
private let attributes = KromaActivityAttributes(kind: "downloads", href: "kroma://downloads", labels: labels, language: "fr")

@MainActor
final class Lab: ObservableObject {
  @Published var said = "ready"
  private var poster = WidgetPayloadImage(file: "a", url: "http://127.0.0.1:8123/poster.png", headers: [:])
  private var state = Said(title: "", detail: "", clock: ActivityClock(elapsed: 0, total: 1, at: Date(), runs: false), resting: false)

  init() {
    Task {
      await ActivityPresses.shared.listen { press in
        Task { await self.answer(press) }
      }
    }
  }

  func answer(_ press: ActivityPress) async {
    log.notice("LAB answers \(press.action)")
    defer { log.notice("LAB settled \(press.action)") }
    UserDefaults.standard.set((UserDefaults.standard.stringArray(forKey: "presses") ?? []) + [press.action], forKey: "presses")
    let passed = Date().timeIntervalSince(state.clock.at)
    state.resting = press.action == "pause"
    state.clock.elapsed += state.clock.runs ? passed : 0
    state.clock.at = Date()
    state.clock.runs = !state.resting
    state.detail = state.resting ? "En pause" : "Stranger Things · S04E02"
    await show()
    await ActivityPresses.shared.settle(press.id)
  }

  func show() async {
    do {
      try await ActivityStore.shared.show(attributes, state, picture: poster)
      said = "shown"
    } catch {
      said = "refused \(error)"
    }
  }

  func remote(_ scene: String) async {
    _ = try? await URLSession.shared.data(from: URL(string: "http://127.0.0.1:8124/reset")!)
    let isCast = scene != "kroma"
    let words = ["pause": "Pause", "resume": "Lecture", "back": "Reculer de 10 s", "forward": "Avancer de 10 s", "stop": "Arrêter la diffusion"]
    let remote = KromaActivityAttributes(kind: "remote", href: "kroma://cast", labels: words, language: "fr")
    let clock = ActivityClock(elapsed: scene == "hour" ? 3585 : 1890, total: isCast ? 9360 : 4500, at: Date(), runs: true)
    let title = isCast ? "Dune : deuxième partie" : "Stranger Things"
    let state = Said(title: title, detail: isCast ? "Lecture sur TV du salon" : "S04E04 · TV du salon", clock: clock, resting: false)
    let target = isCast
      ? #"{"device":"TV du salon","playingOn":"Lecture sur TV du salon","googleCast":{"host":"127.0.0.1","item":"i1"}}"#
      : #"{"device":"TV du salon","playingOn":"Lecture sur TV du salon","kroma":{"server":"http://127.0.0.1:8124","receiver":"tv-salon-01","token":"old","accessToken":"long","headers":{}}}"#
    do {
      try TargetStore.keep(Data(target.utf8))
      try await ActivityStore.shared.show(remote, state, picture: WidgetPayloadImage(file: "a", url: "http://127.0.0.1:8123/poster.png", headers: [:]))
      said = "shown"
    } catch {
      said = "refused \(error)"
    }
  }

  func run(_ scene: String) async {
    said = "busy"
    poster = WidgetPayloadImage(file: "a", url: "http://127.0.0.1:8123/poster.png", headers: [:])
    let clock = { (elapsed: Double, total: Double, runs: Bool) in ActivityClock(elapsed: elapsed, total: total, at: Date(), runs: runs) }
    switch scene {
    case "several":
      state = Said(title: "3 titres", detail: "Stranger Things · S04E02", clock: clock(400, 1100, true), resting: false, pace: "11,4 Mo/s")
    case "crawl":
      poster = WidgetPayloadImage(file: "demo", url: "https://demo.kroma.tv/api/items/4c352e65e15ddde3/poster", headers: [:])
      state = Said(title: "Black Mirror", detail: "S01E01 · 1,6 Go", clock: clock(970, 161_726, true), resting: false, pace: "11 Ko/s")
    case "hours":
      poster = WidgetPayloadImage(file: "gone", url: "http://127.0.0.1:8124/gone", headers: [:])
      state = Said(title: "Dune : deuxième partie", detail: "24,8 Go", clock: clock(1500, 6500, true), resting: false, pace: "4,8 Mo/s")
    case "broken":
      poster = WidgetPayloadImage(file: "broken", url: "http://127.0.0.1:8124/broken", headers: [:])
      state = Said(title: "Dune", detail: "6,2 Go", clock: clock(300, 900, true), resting: false, pace: "9 Mo/s")
    case "slow":
      poster = WidgetPayloadImage(file: "slow", url: "http://127.0.0.1:8124/slow", headers: [:])
      state = Said(title: "Dune", detail: "6,2 Go", clock: clock(300, 900, true), resting: false, pace: "9 Mo/s")
    case "beside":
      await remote("cast")
      return
    case "measuring":
      state = Said(title: "Dune", detail: "Calcul du temps restant", clock: clock(0.02, 1, false), resting: false)
    case "done":
      let last = Said(title: "3 titres", detail: "Téléchargé", clock: clock(1, 1, false), resting: false)
      await ActivityStore.shared.end("downloads", saying: last)
      said = "ended"
      return
    case "cast", "kroma", "hour":
      await ActivityStore.shared.end("downloads", saying: nil)
      await remote(scene)
      return
    default:
      await ActivityStore.shared.end("downloads", saying: nil)
      await ActivityStore.shared.end("remote", saying: nil)
      said = "ended"
      return
    }
    await show()
  }
}

@main
struct LabApp: App {
  @StateObject private var lab = Lab()

  var body: some Scene {
    WindowGroup {
      VStack(spacing: 20) {
        Text(lab.said).accessibilityIdentifier("said")
        Text((UserDefaults.standard.stringArray(forKey: "presses") ?? []).joined(separator: ",") + "!").accessibilityIdentifier("presses")
        ForEach(["several", "crawl", "hours", "broken", "slow", "beside", "measuring", "done", "cast", "hour", "end"], id: \.self) { scene in
          Button(scene) { Task { await lab.run(scene) } }
        }
      }
    }
  }
}
