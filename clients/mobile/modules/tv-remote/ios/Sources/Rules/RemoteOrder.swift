import Foundation

/** What a button of the remote asks of the TV. */
enum RemoteOrder: Equatable, Sendable {
  static let kind = "remote"

  case pause
  case resume
  case skip(Double)
  case stop

  private static let actions: [String: RemoteOrder] = [
    "pause": .pause, "resume": .resume, "back": .skip(-10), "forward": .skip(10), "stop": .stop,
  ]

  /** The order behind `button`, `remote.<action>`, or nil for the button of another activity. */
  init?(button: String) {
    let parts = button.split(separator: ".", maxSplits: 1).map(String.init)
    guard parts.count == 2, parts[0] == Self.kind, let order = Self.actions[parts[1]] else {
      return nil
    }
    self = order
  }
}
