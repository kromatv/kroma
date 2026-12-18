import SwiftUI
import WidgetKit

struct ArtworkView: View {
  let node: ImageNode<String>
  let slot: Slot
  let context: RenderContext
  @Environment(\.widgetRenderingMode) private var renderingMode

  var body: some View {
    frame
      .overlay { picture }
      .overlay { scrim }
      .clipShape(RoundedRectangle(cornerRadius: context.tokens.radius(node.radius), style: .continuous))
      .placed(in: slot, growing: node.grow == true)
  }

  @ViewBuilder private var frame: some View {
    if let aspect = node.aspect {
      Color.clear.aspectRatio(aspect, contentMode: .fit).frame(width: node.width.map { CGFloat($0) })
    } else if let width = node.width {
      Color.clear.frame(width: width).frame(maxHeight: .infinity)
    } else {
      Color.clear.frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  @ViewBuilder private var picture: some View {
    if let image = context.images[node.source] {
      switch node.fit {
      case .cover:
        Image(decorative: image, scale: 1).resizable().desaturatedWhenAccented().scaledToFill()
      case .contain:
        Image(decorative: image, scale: 1).resizable().desaturatedWhenAccented().scaledToFit()
      }
    }
  }

  @ViewBuilder private var scrim: some View {
    if node.scrim == true, renderingMode == .fullColor {
      let ground = context.tokens.ground
      LinearGradient(
        stops: context.tokens.scrim.map { .init(color: ground.opacity($0.alpha), location: $0.at) },
        startPoint: .bottom,
        endPoint: .top
      )
    }
  }
}

extension Image {
  @ViewBuilder func desaturatedWhenAccented() -> some View {
    if #available(iOS 18.0, *) {
      widgetAccentedRenderingMode(.desaturated)
    } else {
      self
    }
  }
}
