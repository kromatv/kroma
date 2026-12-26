import SwiftUI

typealias Said = KromaActivityAttributes.ContentState

private let labels = [
  "pause": "Pause", "resume": "Reprendre", "timeLeft": "Il reste {time}", "late": "Calcul du temps restant",
]
private let attributes = KromaActivityAttributes(kind: "downloads", href: "kroma://downloads", labels: labels)

@MainActor
final class Lab: ObservableObject {
  @Published var said = "ready"
  private var state = Said(title: "", detail: "", clock: ActivityClock(elapsed: 0, total: 1, at: Date(), runs: false), resting: false)

  init() {
    Task {
      await ActivityPresses.shared.listen { press in
        Task { await self.answer(press) }
      }
    }
  }

  func answer(_ press: ActivityPress) async {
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
    let picture = WidgetPayloadImage(file: "a", url: "http://127.0.0.1:8123/poster.png", headers: [:])
    do {
      try await ActivityStore.shared.show(attributes, state, picture: picture)
      said = "shown"
    } catch {
      said = "refused \(error)"
    }
  }

  func run(_ scene: String) async {
    let clock = { (elapsed: Double, total: Double, runs: Bool) in ActivityClock(elapsed: elapsed, total: total, at: Date(), runs: runs) }
    switch scene {
    case "several":
      state = Said(title: "3 titres", detail: "Stranger Things · S04E02", clock: clock(400, 1100, true), resting: false)
    case "measuring":
      state = Said(title: "Dune", detail: "Calcul du temps restant", clock: clock(0.02, 1, false), resting: false)
    case "short":
      state = Said(title: "Le Seigneur des anneaux : la communauté de l'anneau", detail: "", clock: clock(20, 26, true), resting: false)
    case "done":
      let last = Said(title: "3 titres", detail: "Téléchargé", clock: clock(1, 1, false), resting: false)
      await ActivityStore.shared.end("downloads", saying: last)
      said = "ended"
      return
    default:
      await ActivityStore.shared.end("downloads", saying: nil)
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
        ForEach(["several", "measuring", "short", "done", "end"], id: \.self) { scene in
          Button(scene) { Task { await lab.run(scene) } }
        }
      }
    }
  }
}
