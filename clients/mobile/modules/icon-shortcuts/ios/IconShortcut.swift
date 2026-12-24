import ExpoModulesCore
import UIKit

enum ShortcutIcon: String, Enumerable {
  case play
  case search
  case bookmark
  case download

  var symbol: String {
    switch self {
    case .play: return "play.fill"
    case .search: return "magnifyingglass"
    case .bookmark: return "bookmark"
    case .download: return "arrow.down.circle"
    }
  }
}

struct IconShortcut: Record {
  static let targetKey = "target"

  @Field var id: String = ""
  @Field var title: String = ""
  @Field var subtitle: String? = nil
  @Field var icon: ShortcutIcon = .play
  @Field var target: String = ""

  var item: UIApplicationShortcutItem {
    UIApplicationShortcutItem(
      type: id,
      localizedTitle: title,
      localizedSubtitle: subtitle,
      icon: UIApplicationShortcutIcon(systemImageName: icon.symbol),
      userInfo: [Self.targetKey: target as NSString]
    )
  }
}
