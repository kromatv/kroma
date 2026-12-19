internal import ExpoAppIntents
internal import ExpoModulesCore

final class AppIntentsSetup: Module {
  public func definition() -> ExpoModulesCore.ModuleDefinition {
    Name("AppIntentsSetup")

    OnCreate {
      if #available(iOS 18.0, *) {
        AppEntityIdentifierRegistry.shared.registerIndexed(TitleCatalog.kind, as: TitleEntity.self)
      }
      Task {
        await AppIntentDispatcher.shared.setShortcutsRefreshHandler(refreshShortcuts)
        refreshShortcuts()
      }
    }

    AsyncFunction("keepPosters") { (posters: [String: String]) async -> Int in
      await SpotlightPosters.keep(posters)
    }
  }
}

@Sendable private func refreshShortcuts() {
  KromaShortcuts.updateAppShortcutParameters()
}
