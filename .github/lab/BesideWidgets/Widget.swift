import SwiftUI
import WidgetKit

@main
struct BesideWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: BesideAttributes.self) { context in
      Text(context.state.name).padding()
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.center) { Text(context.state.name) }
      } compactLeading: {
        sign
      } compactTrailing: {
        Text("1").foregroundStyle(.green)
      } minimal: {
        sign
      }
    }
  }

  private var sign: some View { Image(systemName: "personalhotspot").foregroundStyle(.green) }
}
