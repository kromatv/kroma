import AppIntents
internal import ExpoAppIntents

struct PlayTitleIntent: AppIntent {
  static let title: LocalizedStringResource = "Play a Title"
  static let description = IntentDescription(
    "Plays a movie, or a series where you left it, in KROMA."
  )
  static let openAppWhenRun = true

  @Parameter(title: "Title")
  var target: TitleEntity

  @MainActor
  func perform() async throws -> some IntentResult {
    await AppIntentDispatcher.shared.dispatch(name: "playTitle", params: ["id": .string(target.id)])
    return .result()
  }
}
