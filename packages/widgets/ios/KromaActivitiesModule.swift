import ExpoModulesCore
import Foundation

/**
 * Shows, moves and ends the app's Live Activities, and tells JavaScript when one of
 * their buttons is pressed. A press waits for `settle` with its id.
 */
public class KromaActivitiesModule: Module {
  private static let press = "onPress"

  public func definition() -> ModuleDefinition {
    Name("KromaActivities")

    Events(Self.press)

    OnStartObserving(Self.press) { [weak self] in
      let hear: @Sendable (ActivityPress) -> Void = { self?.sendEvent(Self.press, $0.event) }
      Task {
        await ActivityPresses.shared.listen(hear)
      }
    }

    OnStopObserving(Self.press) {
      Task {
        await ActivityPresses.shared.listen(nil)
      }
    }

    AsyncFunction("show") { (activity: ActivityRecord, picture: ImageRequest?) async throws in
      try await ActivityStore.shared.show(activity.attributes, activity.state, picture: picture?.payloadImage)
    }

    AsyncFunction("end") { (kind: String, last: ActivityRecord?) async in
      await ActivityStore.shared.end(kind, saying: last?.state)
    }

    AsyncFunction("settle") { (press: String) async in
      await ActivityPresses.shared.settle(press)
    }
  }
}

struct ActivityRecord: Record {
  @Field var kind: String = ""
  @Field var href: String = ""
  @Field var labels: [String: String] = [:]
  @Field var title: String = ""
  @Field var detail: String = ""
  @Field var elapsed: Double = 0
  @Field var total: Double = 0
  @Field var runs: Bool = false
  @Field var resting: Bool = false
  @Field var pace: String?
  @Field var language: String?

  var attributes: KromaActivityAttributes {
    KromaActivityAttributes(kind: kind, href: href, labels: labels, language: language)
  }

  var state: KromaActivityAttributes.ContentState {
    let clock = ActivityClock(elapsed: elapsed, total: total, at: Date(), runs: runs)
    return .init(title: title, detail: detail, clock: clock, resting: resting, pace: pace)
  }
}
