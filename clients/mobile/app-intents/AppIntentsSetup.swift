internal import ExpoAppIntents
internal import ExpoModulesCore

final class AppIntentsSetup: Module {
  public func definition() -> ExpoModulesCore.ModuleDefinition {
    Name("AppIntentsSetup")

    OnCreate {
      Task {
        await AppIntentDispatcher.shared.setShortcutsRefreshHandler(refreshShortcuts)
        refreshShortcuts()
      }
    }

    AsyncFunction("keepPosters") { (posters: [String: String]) async in
      await SpotlightPosters.keep(posters)
    }

    AsyncFunction("showTitles") { () async throws in
      try await SpotlightTitles.show()
    }
  }
}

@Sendable private func refreshShortcuts() {
  KromaShortcuts.updateAppShortcutParameters()
}
