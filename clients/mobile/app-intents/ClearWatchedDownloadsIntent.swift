import AppIntents
internal import ExpoAppIntents

struct ClearWatchedDownloadsIntent: AppIntent {
  static let title: LocalizedStringResource = "Delete Watched Downloads"
  static let description = IntentDescription(
    "Opens your downloads in KROMA to delete the ones you have watched."
  )
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    await AppIntentDispatcher.shared.dispatch(name: "clearWatchedDownloads")
    return .result()
  }
}
