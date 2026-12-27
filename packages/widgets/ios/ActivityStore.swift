import ActivityKit
import Foundation

/** The app's Live Activities, one of each kind at a time. */
public actor ActivityStore {
  public static let shared = ActivityStore()

  typealias Shown = Activity<KromaActivityAttributes>
  typealias State = KromaActivityAttributes.ContentState

  private static let grace: TimeInterval = 30
  private static let kept: TimeInterval = 30 * 60

  private var asked: [String: Shown] = [:]
  private var coming: [String: String] = [:]

  /** Shows `state`, in the activity already on screen or in a new one, which iOS
   only starts while the app is open. One the person swiped away stays away until
   its kind ends. A `picture` that is not there yet follows once it is fetched. */
  func show(_ attributes: KromaActivityAttributes, _ state: State, picture: WidgetPayloadImage?) async throws {
    let kind = attributes.kind
    let shown = running(kind)
    var drawn = state
    drawn.picture = shown?.content.state.picture == picture?.file ? picture?.file : nil
    if let shown {
      await shown.update(content(drawn))
    } else if asked[kind]?.activityState != .dismissed {
      asked[kind] = try Shown.request(attributes: attributes, content: content(drawn), pushType: nil)
    }
    if let picture, drawn.picture == nil {
      fetch(picture, for: kind)
    } else {
      coming[kind] = nil
    }
  }

  /** Takes the activity of `kind` off the screen, at once or half an hour after it
   last says `state`. */
  func end(_ kind: String, saying state: State?) async {
    coming[kind] = nil
    asked[kind] = nil
    for activity in Shown.activities where activity.attributes.kind == kind {
      guard var last = state, activity.isOnScreen else {
        await activity.end(nil, dismissalPolicy: .immediate)
        continue
      }
      last.picture = activity.content.state.picture
      await activity.end(content(last), dismissalPolicy: .after(Date().addingTimeInterval(Self.kept)))
    }
  }

  /** What the activity of `kind` says, nil when none is on screen. */
  public func moment(of kind: String) -> ActivityMoment? {
    running(kind).map { ActivityMoment($0.content.state) }
  }

  /** Has the activity of `kind` say `moment`. Another title takes its picture away. */
  public func say(_ moment: ActivityMoment, for kind: String) async {
    guard let activity = running(kind) else {
      return
    }
    let was = activity.content.state
    await activity.update(content(moment.state(picture: was.title == moment.title ? was.picture : nil)))
  }

  /** Takes the activity of `kind` off the screen at once. */
  public func end(_ kind: String) async {
    await end(kind, saying: nil)
  }

  private func running(_ kind: String) -> Shown? {
    Shown.activities.first { $0.attributes.kind == kind && $0.isOnScreen }
  }

  private func content(_ state: State) -> ActivityContent<State> {
    ActivityContent(state: state, staleDate: state.clock.span?.upperBound.addingTimeInterval(Self.grace))
  }

  private func fetch(_ picture: WidgetPayloadImage, for kind: String) {
    guard coming[kind] != picture.file, running(kind) != nil else {
      return
    }
    coming[kind] = picture.file
    Task {
      let time = await BackgroundTime()
      let jpeg = await ActivityPicture.fetch(picture)
      await draw(jpeg, named: picture.file, in: kind)
      await time.end()
    }
  }

  private func draw(_ jpeg: Data?, named file: String, in kind: String) async {
    guard coming[kind] == file else {
      return
    }
    coming[kind] = nil
    guard let jpeg, let shown = running(kind), ActivityPicture.keep(jpeg, for: kind) else {
      return
    }
    var state = shown.content.state
    state.picture = file
    await shown.update(content(state))
  }
}

extension Activity {
  fileprivate var isOnScreen: Bool {
    activityState == .active || activityState == .stale
  }
}
