import Foundation
import QuartzCore
import os

/// The clock of a film, which stands on the first frame until it is cued.
final class Timeline: Sendable {
  private struct Cue {
    var cued: Double = 0
    var begun: CFTimeInterval = 0
    var freed: CFTimeInterval = .infinity
  }

  private let clock = OSAllocatedUnfairLock(initialState: Cue())

  /// Plays as if the film had begun at that time, in milliseconds since 1970. Zero cues nothing.
  func cue(_ at: Double) {
    let gone = max(0, Date().timeIntervalSince1970 - at / 1000)
    let begun = CACurrentMediaTime() - gone
    clock.withLock { now in
      if at > 0, at != now.cued {
        now.cued = at
        now.begun = begun
      }
    }
  }

  /// Lets the film go on past its rest, from now on.
  func letEnd() {
    let time = CACurrentMediaTime()
    clock.withLock { $0.freed = min($0.freed, time) }
  }

  /// Nothing before the film is cued.
  func played(at time: CFTimeInterval) -> glfilm_played? {
    clock.withLock { now in
      now.cued > 0 ? glfilm_played(seconds: max(0, time - now.begun), freed: now.freed - now.begun) : nil
    }
  }
}
