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
  var side: CGFloat = 44

  var body: some View {
    VStack(spacing: 4) {
      RemoteTimeline(activity: activity)
      HStack(spacing: 0) {
        Group {
          button("back", "gobackward.10")
          ActivityTurn(activity: activity, look: ButtonLook(side: side, glyph: 30))
          button("forward", "goforward.10")
          button("stop", "stop.fill")
        }
        .frame(maxWidth: .infinity)
      }
    }
    .environment(\.layoutDirection, .leftToRight)
  }

  private func button(_ action: String, _ symbol: String) -> some View {
    ActivityButton(activity: activity, action: action, symbol: symbol, look: ButtonLook(side: side, glyph: 23))
  }
}

struct RemoteTimeline: View {
  let activity: ShownActivity

  var body: some View {
    HStack(spacing: 6) {
      elapsed.frame(width: widest, alignment: .leading).multilineTextAlignment(.leading)
      ActivityBar(activity: activity)
      left.frame(width: widest, alignment: .trailing).multilineTextAlignment(.trailing)
    }
    .font(.caption.weight(.medium))
    .monospacedDigit()
    .lineLimit(1)
    .foregroundStyle(activity.muted)
    .accessibilityElement(children: .combine)
  }

  private var clock: ActivityClock { activity.state.clock }
  private var widest: CGFloat { clock.total < 3600 ? 44 : 58 }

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
