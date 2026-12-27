import ActivityKit
import SwiftUI

@main
struct BesideApp: App {
  @State private var said = "ready"

  var body: some Scene {
    WindowGroup {
      VStack(spacing: 20) {
        Text(said).accessibilityIdentifier("said")
        Button("share") {
          do {
            _ = try Activity.request(attributes: BesideAttributes(), content: ActivityContent(state: .init(name: "iPhone"), staleDate: nil))
            said = "shown"
          } catch {
            said = "refused \(error)"
          }
        }
        Button("end") {
          Task {
            for activity in Activity<BesideAttributes>.activities {
              await activity.end(nil, dismissalPolicy: .immediate)
            }
            said = "ended"
          }
        }
      }
    }
  }
}
