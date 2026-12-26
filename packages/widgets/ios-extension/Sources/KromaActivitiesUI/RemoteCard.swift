import SwiftUI

struct RemoteCard: View {
  let activity: ShownActivity

  var body: some View {
    HStack(spacing: 14) {
      ActivityPictureView(activity: activity, height: 112)
      VStack(alignment: .leading, spacing: 8) {
        ActivityTitles(activity: activity)
        RemoteControls(activity: activity)
      }
    }
    .padding(14)
  }
}

struct RemoteControls: View {
  let activity: ShownActivity

  var body: some View {
    VStack(spacing: 4) {
      RemoteTimeline(activity: activity)
      HStack(spacing: 0) {
        Group {
          ActivityButton(activity: activity, action: "back", symbol: "gobackward.10", isMain: false)
          ActivityTurn(activity: activity)
          ActivityButton(activity: activity, action: "forward", symbol: "goforward.10", isMain: false)
          ActivityButton(activity: activity, action: "stop", symbol: "stop.fill", isMain: false)
        }
        .frame(maxWidth: .infinity)
      }
    }
    .environment(\.layoutDirection, .leftToRight)
  }
}

struct RemoteTimeline: View {
  private static let widest: CGFloat = 54

  let activity: ShownActivity

  var body: some View {
    HStack(spacing: 6) {
      elapsed.frame(width: Self.widest, alignment: .leading).multilineTextAlignment(.leading)
      ActivityMeter(activity: activity).progressViewStyle(.linear)
      left.frame(width: Self.widest, alignment: .trailing).multilineTextAlignment(.trailing)
    }
    .font(.caption2)
    .monospacedDigit()
    .lineLimit(1)
    .foregroundStyle(activity.muted)
    .accessibilityElement(children: .combine)
  }

  private var clock: ActivityClock { activity.state.clock }

  private var elapsed: Text {
    clock.span.map { Text(timerInterval: $0, countsDown: false) } ?? Text(clock.elapsed.asClock)
  }

  private var left: Text {
    if let span = clock.span {
      return Text("-\(Text(timerInterval: span, countsDown: true))")
    }
    return Text(clock.total > 0 ? "-\((clock.total - clock.elapsed).asClock)" : "")
  }
}

extension Double {
  fileprivate var asClock: String {
    let isLong = self >= 3600
    return Duration.seconds(max(0, self)).formatted(.time(pattern: isLong ? .hourMinuteSecond : .minuteSecond))
  }
}
