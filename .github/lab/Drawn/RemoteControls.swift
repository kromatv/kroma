import SwiftUI

struct RemoteControls: View {
  let activity: ShownActivity
  var side: CGFloat = 44

  var body: some View {
    VStack(spacing: 4) {
      RemoteTimeline(activity: activity)
      HStack(spacing: 0) {
        Group {
          skip("back", "gobackward.10")
          ActivityTurn(activity: activity, look: ButtonLook(side: side, glyph: 32))
          skip("forward", "goforward.10")
        }
        .frame(maxWidth: .infinity)
      }
    }
    .environment(\.layoutDirection, .leftToRight)
  }

  private func skip(_ action: String, _ symbol: String) -> some View {
    ActivityButton(activity: activity, action: action, symbol: symbol, look: ButtonLook(side: side, glyph: 26))
  }
}

struct RemoteTimeline: View {
  let activity: ShownActivity

  var body: some View {
    HStack(spacing: 6) {
      elapsed.frame(width: width(clock.elapsed), alignment: .leading).multilineTextAlignment(.leading)
      ActivityBar(activity: activity)
      left.frame(width: width(clock.total - clock.elapsed), alignment: .trailing).multilineTextAlignment(.trailing)
    }
    .font(.caption.weight(.medium))
    .monospacedDigit()
    .lineLimit(1)
    .minimumScaleFactor(0.7)
    .foregroundStyle(activity.muted)
    .accessibilityElement(children: .combine)
  }

  private var clock: ActivityClock { activity.state.clock }

  private func width(_ seconds: Double) -> CGFloat { seconds < 3600 ? 44 : 58 }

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
