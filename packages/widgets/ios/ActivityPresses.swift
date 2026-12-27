import Foundation

struct ActivityPress: Sendable {
  let id = UUID().uuidString
  let kind: String
  let action: String

  var event: [String: String] {
    ["id": id, "kind": kind, "action": action]
  }
}

/** Hands the buttons of a Live Activity to JavaScript, which a press may have to
 start first, and keeps the app awake until it has answered. */
public actor ActivityPresses {
  public static let shared = ActivityPresses()

  private static let patience: Duration = .seconds(20)

  private var hear: (@Sendable (ActivityPress) -> Void)?
  private var unheard: [ActivityPress] = []
  private var answers: [String: CheckedContinuation<Void, Never>] = [:]

  /** Returns once JavaScript has done what `button` asks (`<kind>.<action>`), or
   after twenty seconds without an answer. */
  public func press(_ button: String) async {
    let parts = button.split(separator: ".", maxSplits: 1).map(String.init)
    guard parts.count == 2 else {
      return
    }
    let press = ActivityPress(kind: parts[0], action: parts[1])
    let limit = Task {
      try? await Task.sleep(for: Self.patience)
      settle(press.id)
    }
    await withCheckedContinuation { answer in
      answers[press.id] = answer
      tell(press)
    }
    limit.cancel()
  }

  func listen(_ hear: (@Sendable (ActivityPress) -> Void)?) {
    self.hear = hear
    guard hear != nil else {
      return
    }
    let waiting = unheard
    unheard = []
    waiting.forEach(tell)
  }

  func settle(_ id: String) {
    unheard.removeAll { $0.id == id }
    answers.removeValue(forKey: id)?.resume()
  }

  private func tell(_ press: ActivityPress) {
    guard let hear else {
      unheard.append(press)
      return
    }
    hear(press)
  }
}
