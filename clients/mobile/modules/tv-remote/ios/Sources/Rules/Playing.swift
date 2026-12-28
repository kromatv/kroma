import Foundation

/** What plays on a TV, and where in it. Seconds of the title. */
struct Playing: Equatable, Sendable {
  var title: String?
  var episode: String?
  var position: Double
  var total: Double?
  var runs: Bool

  /** Where `order` takes it, before the TV has said so. */
  func after(_ order: RemoteOrder) -> Playing {
    var next = self
    switch order {
    case .pause: next.runs = false
    case .resume: next.runs = true
    case .skip(let seconds): next.position = min(max(0, position + seconds), total ?? .infinity)
    case .stop: break
    }
    return next
  }
}

/** One TV this phone can give an order to with the app asleep. */
protocol Television: Sendable {
  /** Carries out `order` and says what the TV does then, nil when it plays nothing of
   this phone's any more. `was` is what the phone last knew, and `restedFor` how long
   it has stood still. */
  func carryOut(_ order: RemoteOrder, was: Playing, restedFor: TimeInterval) async throws -> Playing?
}

struct TelevisionError: Error, Equatable {
  let reason: String

  init(_ reason: String) {
    self.reason = reason
  }
}
