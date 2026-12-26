import ActivityKit
import SwiftUI
import WidgetKit

/// The app's Live Activities, on the Lock Screen and in the Dynamic Island.
struct KromaActivityWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: KromaActivityAttributes.self) { context in
      let activity = ShownActivity(context)
      ActivityCard(activity: activity)
        .activityBackgroundTint(activity.ground.opacity(0.9))
        .activitySystemActionForegroundColor(.white)
        .widgetURL(activity.destination)
    } dynamicIsland: { context in
      island(ShownActivity(context))
    }
  }

  private func island(_ activity: ShownActivity) -> DynamicIsland {
    DynamicIsland {
      DynamicIslandExpandedRegion(.leading) {
        ActivityPictureView(activity: activity, height: 54)
      }
      DynamicIslandExpandedRegion(.center) {
        ActivityTitles(activity: activity).frame(maxWidth: .infinity, alignment: .leading)
      }
      DynamicIslandExpandedRegion(.trailing) {
        ActivityTurn(activity: activity)
      }
      DynamicIslandExpandedRegion(.bottom) {
        ActivityProgress(activity: activity)
      }
    } compactLeading: {
      ActivitySymbol(activity: activity)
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
    VStack(spacing: 12) {
      HStack(spacing: 12) {
        ActivityPictureView(activity: activity, height: 60)
        ActivityTitles(activity: activity)
        Spacer(minLength: 0)
        ActivityTurn(activity: activity)
      }
      ActivityProgress(activity: activity)
    }
    .padding(16)
  }
}
