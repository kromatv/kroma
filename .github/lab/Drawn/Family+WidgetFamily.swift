import WidgetKit

extension Family {
  var widgetFamily: WidgetFamily {
    switch self {
    case .small: .systemSmall
    case .medium: .systemMedium
    case .large: .systemLarge
    case .extraLarge: .systemExtraLarge
    case .circular: .accessoryCircular
    case .rectangular: .accessoryRectangular
    case .inline: .accessoryInline
    }
  }

  init?(_ widgetFamily: WidgetFamily) {
    guard let family = Family.allCases.first(where: { $0.widgetFamily == widgetFamily }) else {
      return nil
    }
    self = family
  }
}
