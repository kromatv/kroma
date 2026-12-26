import CoreGraphics
import Foundation
import WidgetKit

struct KromaEntry: TimelineEntry {
  enum Content {
    case drawn(DrawnWidget)
    case empty(Tokens?)
  }

  let date: Date
  let content: Content
}

struct DrawnWidget {
  let family: ResolvedFamily
  let tokens: Tokens
  let images: [String: CGImage]
}
