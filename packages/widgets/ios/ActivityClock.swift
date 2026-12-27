import Foundation

/** How much of something is behind it: `elapsed` of `total` seconds at `at`, and
 whether the time goes by from there. */
struct ActivityClock: Codable, Hashable, Sendable {
  var elapsed: Double
  var total: Double
  var at: Date
  var runs: Bool

  var fraction: Double {
    total > 0 ? min(1, max(0, elapsed / total)) : 0
  }

  /** From when to when the system fills the bar by itself, nil when it stands still. */
  var span: ClosedRange<Date>? {
    guard runs, total > elapsed else {
      return nil
    }
    let start = at.addingTimeInterval(-elapsed)
    return start...start.addingTimeInterval(total)
  }
}
