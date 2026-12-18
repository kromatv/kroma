import AppIntents
internal import ExpoAppIntents

struct OpenTitleIntent: OpenIntent {
  static let title: LocalizedStringResource = "Open a Title"
  static let description = IntentDescription("Opens the page of a movie or a series in KROMA.")
  static let openAppWhenRun = true

  @Parameter(title: "Title")
  var target: TitleEntity

  @MainActor
  func perform() async throws -> some IntentResult {
    await AppIntentDispatcher.shared.dispatch(name: "openTitle", params: ["id": .string(target.id)])
    return .result()
  }
}
