import SwiftUI

struct ActivityOutlook: View {
  let activity: ShownActivity

  var body: some View {
    HStack(spacing: 8) {
      ActivityTimeLeft(activity: activity).foregroundStyle(.white)
      Spacer(minLength: 0)
      if let pace = activity.state.pace, !activity.isStale {
        Text(pace).foregroundStyle(activity.muted).fixedSize()
      }
    }
    .font(.subheadline.weight(.medium))
    .monospacedDigit()
    .lineLimit(1)
    .environment(\.locale, activity.locale)
  }
}

struct ActivityTimeLeft: View {
  private static let time = "{time}"
  private static let hour: TimeInterval = 3600

  let activity: ShownActivity

  var body: some View {
    if activity.isStale {
      Text(activity.label("late"))
    } else if let span = activity.state.clock.span, let around {
      Text("\(around.before)\(countdown(span))\(around.after)")
    }
  }

  private func countdown(_ span: ClosedRange<Date>) -> Text {
    if #available(iOS 18, *), span.upperBound.timeIntervalSinceNow >= Self.hour {
      let hours = Date.ComponentsFormatStyle(
        style: .abbreviated,
        locale: activity.locale,
        calendar: .current,
        fields: [.hour, .minute]
      )
      return Text(.dateRange(endingAt: span.upperBound), format: hours)
    }
    return Text(timerInterval: span, countsDown: true)
  }

  private var around: (before: String, after: String)? {
    let label = activity.label("timeLeft")
    guard let time = label.range(of: Self.time) else {
      return nil
    }
    return (String(label[..<time.lowerBound]), String(label[time.upperBound...]))
  }
}
