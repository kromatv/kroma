import Foundation

/** How much of something is behind it: `elapsed` of `total` seconds at `at`, and
 whether the time goes by from there. */
struct ActivityClock: Codable, Hashable, Sendable {
  private static let least = 0.05

  var elapsed: Double
  var total: Double
  var at: Date
  var runs: Bool

  var fraction: Double {
    total > 0 ? min(1, max(0, elapsed / total)) : 0
  }

  /** The same clock with a bar that shows from its first second on, and still ends
   when it did. */
  var inSight: ActivityClock {
    guard elapsed > 0, fraction < Self.least else {
      return self
    }
    var clock = self
    clock.total = (total - elapsed) / (1 - Self.least)
    clock.elapsed = clock.total * Self.least
    return clock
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
