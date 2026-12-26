import Foundation
import KromaWidgets

/** Carries out the buttons of the remote's Live Activity, one after the other, with the
 app asleep or closed. The activity shows the order at once, and then what the TV says. */
public actor RemotePresses {
  public static let shared = RemotePresses()

  private var last: Task<Void, Never>?
  private var waiting = 0

  /** Returns once the TV has answered `button`, or at once with false when it is none
   of the remote's. */
  public func press(_ button: String) async -> Bool {
    guard let order = RemoteOrder(button: button) else {
      return false
    }
    waiting += 1
    let before = last
    let turn = Task {
      let shown = await announce(order)
      await before?.value
      await carryOut(order, shown: shown)
    }
    last = turn
    await turn.value
    return true
  }

  /** Shows `order` as if the TV had already carried it out, and returns what stood there. */
  private func announce(_ order: RemoteOrder) async -> ActivityMoment? {
    let shown = await ActivityStore.shared.moment(of: RemoteOrder.kind)
    if let shown {
      await ActivityStore.shared.say(shown.after(order), for: RemoteOrder.kind)
    }
    return shown
  }

  private func carryOut(_ order: RemoteOrder, shown: ActivityMoment?) async {
    defer { waiting -= 1 }
    guard let shown, let target = TargetStore.read(), let television = target.television else {
      await ActivityStore.shared.end(RemoteOrder.kind)
      return
    }
    do {
      let restedFor = shown.resting ? Date().timeIntervalSince(shown.at) : 0
      guard let playing = try await television.carryOut(order, was: shown.playing, restedFor: restedFor) else {
        await ActivityStore.shared.end(RemoteOrder.kind)
        return
      }
      await show(shown.saying(playing, on: target))
    } catch {
      await show(shown)
    }
  }

  private func show(_ moment: ActivityMoment) async {
    if waiting == 1 {
      await ActivityStore.shared.say(moment, for: RemoteOrder.kind)
    }
  }
}

extension ActivityMoment {
  fileprivate var playing: Playing {
    let position = elapsed + (runs ? Date().timeIntervalSince(at) : 0)
    let end = total > 0 ? total : nil
    return Playing(position: min(position, end ?? .infinity), total: end, runs: !resting)
  }

  fileprivate func after(_ order: RemoteOrder) -> ActivityMoment {
    order == .stop ? self : showing(playing.after(order))
  }

  fileprivate func saying(_ playing: Playing, on target: TvTarget) -> ActivityMoment {
    var next = showing(playing)
    if let title = playing.title {
      next.title = title
      next.detail = target.line(for: playing)
    }
    return next
  }

  private func showing(_ playing: Playing) -> ActivityMoment {
    var next = self
    next.elapsed = playing.position
    next.total = playing.total ?? total
    next.runs = playing.runs && playing.total != nil
    next.resting = !playing.runs
    next.at = Date()
    return next
  }
}
