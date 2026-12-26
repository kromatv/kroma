import SwiftUI

struct ActivitySymbol: View {
  let activity: ShownActivity

  var body: some View {
    Image(systemName: activity.symbol).foregroundStyle(activity.accent)
  }
}

struct ActivityMark: View {
  let activity: ShownActivity

  var body: some View {
    if activity.isRemote, activity.picture != nil {
      ActivityPictureView(activity: activity, height: 24, corner: 4)
    } else {
      ActivitySymbol(activity: activity)
    }
  }
}

struct ActivityPictureView: View {
  private static let aspect = 2.0 / 3

  let activity: ShownActivity
  let height: CGFloat
  var corner: CGFloat = 8

  var body: some View {
    if let picture = activity.picture {
      Image(uiImage: picture)
        .resizable()
        .scaledToFill()
        .frame(width: height * Self.aspect, height: height)
        .clipShape(RoundedRectangle(cornerRadius: corner, style: .continuous))
        .accessibilityHidden(true)
    } else {
      ActivitySymbol(activity: activity).font(.system(size: 32)).accessibilityHidden(true)
    }
  }
}

struct ActivityTitles: View {
  let activity: ShownActivity

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(activity.state.title).font(.headline).foregroundStyle(.white)
      Text(activity.state.detail).font(.subheadline).foregroundStyle(activity.muted)
    }
    .lineLimit(1)
  }
}

struct ActivityButton: View {
  let activity: ShownActivity
  let action: String
  let symbol: String
  var isMain = true
  var side: CGFloat = 44

  var body: some View {
    Button(intent: PressActivityIntent(kind: activity.attributes.kind, action: action)) {
      Image(systemName: symbol)
        .font(.system(size: 17, weight: .semibold))
        .foregroundStyle(.white)
        .frame(width: side, height: side)
        .background(.white.opacity(isMain ? 0.16 : 0), in: Circle())
        .contentShape(Circle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel(activity.label(action))
  }
}

struct ActivityTurn: View {
  let activity: ShownActivity
  var side: CGFloat = 44

  var body: some View {
    if !activity.isDone {
      ActivityButton(
        activity: activity,
        action: activity.state.resting ? "resume" : "pause",
        symbol: activity.state.resting ? "play.fill" : "pause.fill",
        side: side
      )
    }
  }
}
