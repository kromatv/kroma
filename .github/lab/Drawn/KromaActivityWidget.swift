import ActivityKit
import SwiftUI
import WidgetKit

/// The app's Live Activities, on the Lock Screen and in the Dynamic Island.
struct KromaActivityWidget: Widget {
  private static let fromCurve: CGFloat = 8

  var body: some WidgetConfiguration {
    ActivityConfiguration(for: KromaActivityAttributes.self) { context in
      let activity = ShownActivity(context)
      card(activity)
        .activityBackgroundTint(activity.ground.opacity(0.9))
        .activitySystemActionForegroundColor(.white)
        .widgetURL(activity.destination)
    } dynamicIsland: { context in
      island(ShownActivity(context))
    }
  }

  @ViewBuilder private func card(_ activity: ShownActivity) -> some View {
    if activity.isRemote {
      RemoteCard(activity: activity)
    } else {
      ActivityCard(activity: activity)
    }
  }

  private func island(_ activity: ShownActivity) -> DynamicIsland {
    DynamicIsland {
      DynamicIslandExpandedRegion(.leading) {
        ActivityPictureView(activity: activity, height: activity.isRemote ? 48 : 64)
          .padding([.top, .leading], Self.fromCurve)
      }
      DynamicIslandExpandedRegion(.center) {
        ActivityTitles(activity: activity).frame(maxWidth: .infinity, alignment: .leading)
      }
      DynamicIslandExpandedRegion(.trailing) {
        if !activity.isRemote {
          ActivityTurn(activity: activity).padding([.top, .trailing], Self.fromCurve)
        }
      }
      DynamicIslandExpandedRegion(.bottom) {
        if activity.isRemote {
          RemoteControls(activity: activity, side: 40).padding(.horizontal, Self.fromCurve)
        } else {
          ActivityProgress(activity: activity).padding([.horizontal, .bottom], Self.fromCurve)
        }
      }
    } compactLeading: {
      ActivityMark(activity: activity)
    } compactTrailing: {
      ActivityRing(activity: activity)
    } minimal: {
      ActivityRing(activity: activity)
    }
    .widgetURL(activity.destination)
    .keylineTint(activity.accent)
  }
}

struct ActivityCard: View {
  let activity: ShownActivity

  var body: some View {
    HStack(spacing: 14) {
      ActivityPictureView(activity: activity, height: 96)
      VStack(alignment: .leading, spacing: 10) {
        HStack(spacing: 12) {
          ActivityTitles(activity: activity)
          Spacer(minLength: 0)
          ActivityTurn(activity: activity)
        }
        ActivityProgress(activity: activity)
      }
    }
    .padding(14)
  }
}
