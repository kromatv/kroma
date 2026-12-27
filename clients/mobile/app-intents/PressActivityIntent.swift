import AppIntents
internal import KromaWidgets
internal import TvRemote

/// A button of a Live Activity, pressed in the Dynamic Island or on the Lock Screen.
/// The widget extension declares an intent of the same name and parameter.
@available(iOS 17.0, *)
struct PressActivityIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Live Activity Button"
  static let isDiscoverable = false

  @Parameter(title: "Button")
  var button: String

  func perform() async throws -> some IntentResult {
    if await !RemotePresses.shared.press(button) {
      await ActivityPresses.shared.press(button)
    }
    return .result()
  }
}
