import SwiftUI
import WidgetKit

struct TextView: View {
  let node: TextNode<String>
  let slot: Slot
  let tokens: Tokens
  @Environment(\.widgetRenderingMode) private var renderingMode

  var body: some View {
    Text(style.uppercase ? node.value.uppercased() : node.value)
      .font(style.font)
      .tracking(style.tracking)
      .lineSpacing(style.extraLineSpacing)
      .lineLimit(node.lines)
      .multilineTextAlignment(node.align?.multiline ?? .leading)
      .foregroundStyle(tokens.ink(node.color ?? node.role.ink, in: renderingMode) ?? .primary)
      .placed(in: slot, alignment: node.align?.frame)
  }

  private var style: TypeStyle {
    tokens.type[node.role]
  }
}
