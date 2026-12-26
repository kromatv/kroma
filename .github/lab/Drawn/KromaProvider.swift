import Foundation
import WidgetKit

struct KromaProvider: TimelineProvider {
  private static let refreshInterval: TimeInterval = 30 * 60

  let kind: String

  func placeholder(in _: Context) -> KromaEntry {
    KromaEntry(date: Date(), content: .empty(WidgetFiles.templates?.tokens))
  }

  func getSnapshot(in context: Context, completion: @escaping (KromaEntry) -> Void) {
    let family = context.family
    let size = context.displaySize
    Task {
      completion(await entry(family: family, size: size))
    }
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<KromaEntry>) -> Void) {
    let family = context.family
    let size = context.displaySize
    Task {
      let current = await entry(family: family, size: size)
      completion(Timeline(entries: [current], policy: .after(current.date.addingTimeInterval(Self.refreshInterval))))
    }
  }

  private func entry(family: WidgetFamily, size: CGSize) async -> KromaEntry {
    let now = Date()
    guard let bundle = WidgetFiles.templates else {
      return KromaEntry(date: now, content: .empty(nil))
    }
    guard let template = Family(family).flatMap({ bundle.widget(kind: kind)?.families[$0] }),
      let payload = WidgetFiles.payload(kind: kind),
      let data = try? WidgetData.decode(Data(payload.data.utf8))
    else {
      return KromaEntry(date: now, content: .empty(bundle.tokens))
    }
    let resolved = template.resolve(.object(data.data))
    let cache = ImageCache(kind: kind, images: payload.images)
    let images = await ImageLoader.load(resolved.content.images, within: size, from: cache)
    cache.removeOthers()
    return KromaEntry(date: now, content: .drawn(DrawnWidget(family: resolved, tokens: bundle.tokens, images: images)))
  }
}
