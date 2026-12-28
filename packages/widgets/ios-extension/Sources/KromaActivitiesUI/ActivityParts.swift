import SwiftUI

struct ActivityCheck: View {
  let activity: ShownActivity

  var body: some View {
    Image(systemName: "checkmark.circle.fill").foregroundStyle(activity.accent)
  }
}

struct ActivityMark: View {
  let activity: ShownActivity

  var body: some View {
    if activity.picture == nil {
      MarkView(size: 20, tint: activity.accent)
    } else {
      ActivityPictureView(activity: activity, height: 24, corner: 5).padding(.leading, 4)
    }
  }
}

struct ActivityPictureView: View {
  private static let aspect = 2.0 / 3
  private static let markShare = 0.4

  let activity: ShownActivity
  let height: CGFloat
  var corner: CGFloat = 8

  var body: some View {
    picture
      .frame(width: height * Self.aspect, height: height)
      .clipShape(RoundedRectangle(cornerRadius: corner, style: .continuous))
      .accessibilityHidden(true)
  }

  @ViewBuilder private var picture: some View {
    if let picture = activity.picture {
      Image(uiImage: picture).resizable().scaledToFill()
    } else {
      Color.white.opacity(0.1).overlay {
        MarkView(size: height * Self.markShare, tint: activity.accent)
      }
    }
  }
}

struct ActivityTitles: View {
  let activity: ShownActivity

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(activity.state.title).font(.headline).foregroundStyle(.white)
      HStack(spacing: 5) {
        if activity.isRemote {
          Image(systemName: "tv.fill").font(.caption2).foregroundStyle(activity.accent).accessibilityHidden(true)
        }
        Text(activity.state.detail).foregroundStyle(activity.muted)
      }
      .font(.subheadline.weight(.medium))
    }
    .lineLimit(1)
  }
}
