import SwiftUI

struct ActivitySymbol: View {
  let activity: ShownActivity

  var body: some View {
    Image(systemName: activity.symbol).foregroundStyle(activity.accent)
  }
}

struct ActivityPictureView: View {
  private static let aspect = 2.0 / 3

  let activity: ShownActivity
  let height: CGFloat

  var body: some View {
    if let picture = activity.picture {
      Image(uiImage: picture)
        .resizable()
        .scaledToFill()
        .frame(width: height * Self.aspect, height: height)
        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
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

struct ActivityTurn: View {
  let activity: ShownActivity

  var body: some View {
    if !activity.state.isDone {
      Button(intent: PressActivityIntent(kind: activity.attributes.kind, action: action)) {
        Image(systemName: activity.state.resting ? "play.fill" : "pause.fill")
          .font(.system(size: 17, weight: .semibold))
          .foregroundStyle(.white)
          .frame(width: 44, height: 44)
          .background(.white.opacity(0.16), in: Circle())
      }
      .buttonStyle(.plain)
      .accessibilityLabel(activity.label(action))
    }
  }

  private var action: String {
    activity.state.resting ? "resume" : "pause"
  }
}
