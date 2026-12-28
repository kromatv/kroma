import SwiftUI

struct ActivityProgress: View {
  let activity: ShownActivity

  var body: some View {
    if !activity.isDone {
      VStack(alignment: .leading, spacing: 8) {
        ActivityBar(activity: activity)
        if activity.isStale || activity.state.clock.span != nil {
          ActivityOutlook(activity: activity)
        }
      }
    }
  }
}

struct ActivityBar: View {
  private static let thickness = 1.5

  let activity: ShownActivity

  var body: some View {
    ActivityMeter(activity: activity).progressViewStyle(.linear).scaleEffect(y: Self.thickness)
  }
}

struct ActivityRing: View {
  let activity: ShownActivity

  var body: some View {
    if activity.isDone {
      ActivityCheck(activity: activity)
    } else {
      ActivityMeter(activity: activity)
        .progressViewStyle(.circular)
        .overlay {
          Image(systemName: activity.glyph)
            .font(.system(size: activity.isRemote ? 8 : 10, weight: .heavy))
            .foregroundStyle(activity.accent)
        }
        .frame(width: 24, height: 24)
    }
  }
}

struct ActivityMeter: View {
  let activity: ShownActivity

  var body: some View {
    meter.tint(activity.accent)
  }

  private var clock: ActivityClock { activity.state.clock.inSight }

  @ViewBuilder private var meter: some View {
    if let span = clock.span {
      ProgressView(timerInterval: span, countsDown: false) {
        EmptyView()
      } currentValueLabel: {
        EmptyView()
      }
    } else {
      ProgressView(value: clock.fraction)
    }
  }
}
