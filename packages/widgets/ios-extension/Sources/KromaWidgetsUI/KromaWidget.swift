import SwiftUI
import WidgetKit

struct KromaWidget {
  let kind: String
  let families: [Family]
  let name: LocalizedStringKey
  let description: LocalizedStringKey

  var configuration: some WidgetConfiguration {
    StaticConfiguration(kind: "tv.kroma.widget.\(kind)", provider: KromaProvider(kind: kind)) { entry in
      KromaWidgetView(entry: entry)
    }
    .configurationDisplayName(name)
    .description(description)
    .supportedFamilies(families.map(\.widgetFamily))
    .contentMarginsDisabled()
  }
}
