import Foundation

/** What a Live Activity says at `at`, for native code that moves it with the app asleep. */
public struct ActivityMoment: Equatable, Sendable {
  public var title: String
  public var detail: String
  public var elapsed: Double
  public var total: Double
  public var runs: Bool
  public var resting: Bool
  public var at: Date

  init(_ state: KromaActivityAttributes.ContentState) {
    title = state.title
    detail = state.detail
    elapsed = state.clock.elapsed
    total = state.clock.total
    runs = state.clock.runs
    resting = state.resting
    at = state.clock.at
  }

  func state(picture: String?) -> KromaActivityAttributes.ContentState {
    let clock = ActivityClock(elapsed: elapsed, total: total, at: at, runs: runs)
    return .init(title: title, detail: detail, clock: clock, resting: resting, picture: picture)
  }
}
