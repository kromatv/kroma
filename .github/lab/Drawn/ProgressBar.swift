import SwiftUI
import WidgetKit

struct ProgressBar: View {
  private static let thickness: CGFloat = 4

  let node: ProgressNode<Double>
  let slot: Slot
  let tokens: Tokens
  @Environment(\.widgetRenderingMode) private var renderingMode

  var body: some View {
    GeometryReader { proxy in
      Capsule()
        .fill(track)
        .overlay(alignment: .leading) {
          Capsule().fill(ink).frame(width: proxy.size.width * CGFloat(node.value)).widgetAccentable()
        }
    }
    .frame(height: Self.thickness)
    .placed(in: slot)
  }

  private var ink: Color {
    tokens.ink(node.color ?? "accent", in: renderingMode) ?? .accentColor
  }

  private var track: Color {
    tokens.ink(node.track ?? "borderStrong", in: renderingMode) ?? .clear
  }
}
