import SwiftUI

struct ButtonLook {
  var side: CGFloat = 44
  var glyph: CGFloat = 18
  var ground = 0.0

  static let alone = ButtonLook(ground: 0.16)
}

struct ActivityButton: View {
  let activity: ShownActivity
  let action: String
  let symbol: String
  let look: ButtonLook

  var body: some View {
    Button(intent: PressActivityIntent(kind: activity.attributes.kind, action: action)) {
      Image(systemName: symbol)
        .font(.system(size: look.glyph, weight: .semibold))
        .foregroundStyle(.white)
        .frame(width: look.side, height: look.side)
        .background(.white.opacity(look.ground), in: Circle())
        .contentShape(Circle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel(activity.label(action))
  }
}

struct ActivityTurn: View {
  let activity: ShownActivity
  var look = ButtonLook.alone

  var body: some View {
    if activity.isDone {
      ActivityCheck(activity: activity).font(.title)
    } else {
      ActivityButton(
        activity: activity,
        action: activity.state.resting ? "resume" : "pause",
        symbol: activity.state.resting ? "play.fill" : "pause.fill",
        look: look
      )
    }
  }
}

struct ActivityCorner: View {
  let activity: ShownActivity

  var body: some View {
    if activity.isRemote {
      ActivityButton(activity: activity, action: "stop", symbol: "stop.fill", look: .alone)
    } else {
      ActivityTurn(activity: activity)
    }
  }
}
