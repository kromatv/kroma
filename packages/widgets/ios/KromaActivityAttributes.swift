import ActivityKit
import Foundation

/** A Live Activity of the app. The app and the widget extension each compile this
 type, and ActivityKit pairs the two by its name. */
struct KromaActivityAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var title: String
    var detail: String
    var clock: ActivityClock
    var resting: Bool
    var picture: String?
    var pace: String?

    var isDone: Bool {
      !clock.runs && clock.total > 0 && clock.fraction == 1
    }
  }

  let kind: String
  let href: String
  let labels: [String: String]
  var language: String?

  static func pictureAccount(_ kind: String) -> String {
    "activity.\(kind).picture"
  }
}
