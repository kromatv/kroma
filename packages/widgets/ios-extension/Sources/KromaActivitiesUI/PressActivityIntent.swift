import AppIntents

/// A button of a Live Activity. iOS runs the app's own intent of this name, in the
/// app, so this one only says which button was pressed.
struct PressActivityIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Live Activity Button"
  static let isDiscoverable = false

  @Parameter(title: "Button") var button: String

  init() {}

  init(kind: String, action: String) {
    button = "\(kind).\(action)"
  }

  func perform() async throws -> some IntentResult {
    .result()
  }
}
