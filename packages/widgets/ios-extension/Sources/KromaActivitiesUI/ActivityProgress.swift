import SwiftUI

struct ActivityProgress: View {
  let activity: ShownActivity

  var body: some View {
    if !activity.isDone {
      VStack(alignment: .leading, spacing: 6) {
        ActivityMeter(activity: activity).progressViewStyle(.linear)
        ActivityTimeLeft(activity: activity)
          .font(.footnote)
          .monospacedDigit()
          .foregroundStyle(activity.muted)
          .lineLimit(1)
      }
    }
  }
}

struct ActivityRing: View {
  let activity: ShownActivity

  var body: some View {
    if activity.isDone {
      ActivitySymbol(activity: activity)
    } else if activity.isRemote, activity.state.resting {
      Image(systemName: "pause.fill").foregroundStyle(activity.accent)
    } else {
      ActivityMeter(activity: activity).progressViewStyle(.circular).frame(width: 22, height: 22)
    }
  }
}

struct ActivityMeter: View {
  let activity: ShownActivity

  var body: some View {
    meter.tint(activity.accent)
  }

  @ViewBuilder private var meter: some View {
    if let span = activity.state.clock.span {
      ProgressView(timerInterval: span, countsDown: false) {
        EmptyView()
      } currentValueLabel: {
        EmptyView()
      }
    } else {
      ProgressView(value: activity.state.clock.fraction)
    }
  }
}

struct ActivityTimeLeft: View {
  private static let time = "{time}"

  let activity: ShownActivity

  var body: some View {
    if activity.isStale {
      Text(activity.label("late"))
    } else if let span = activity.state.clock.span, let around {
      Text("\(around.before)\(Text(timerInterval: span, countsDown: true))\(around.after)")
    }
  }

  private var around: (before: String, after: String)? {
    let label = activity.label("timeLeft")
    guard let time = label.range(of: Self.time) else {
      return nil
    }
    return (String(label[..<time.lowerBound]), String(label[time.upperBound...]))
  }
}
