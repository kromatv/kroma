import ActivityKit
import Foundation
import SwiftUI
import UIKit
import WidgetKit

struct ShownActivity {
  let attributes: KromaActivityAttributes
  let state: KromaActivityAttributes.ContentState
  let isStale: Bool

  private let tokens = WidgetFiles.templates?.tokens

  init(_ context: ActivityViewContext<KromaActivityAttributes>) {
    attributes = context.attributes
    state = context.state
    isStale = context.isStale
  }

  var accent: Color { tokens.amber }
  var ground: Color { tokens.ground }
  var muted: Color { tokens?.swiftUIColor("textMuted") ?? .secondary }
  var destination: URL? { URL(string: attributes.href) }

  var isRemote: Bool { attributes.kind == "remote" }
  var isDone: Bool { state.isDone && !isRemote }

  var glyph: String {
    if state.resting {
      return "pause.fill"
    }
    return isRemote ? "tv.fill" : "arrow.down"
  }

  var locale: Locale {
    attributes.language.map(Locale.init(identifier:)) ?? .current
  }

  var picture: UIImage? {
    guard state.picture != nil else {
      return nil
    }
    let account = KromaActivityAttributes.pictureAccount(attributes.kind)
    return SharedKeychain.widgets.read(account: account).flatMap(UIImage.init(data:))
  }

  func label(_ name: String) -> String {
    attributes.labels[name] ?? ""
  }
}
