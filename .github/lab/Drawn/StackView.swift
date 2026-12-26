import SwiftUI
import WidgetKit

struct StackView: View {
  let stack: StackNode<ResolvedNode>
  let slot: Slot
  let context: RenderContext
  @Environment(\.widgetRenderingMode) private var renderingMode

  var body: some View {
    arranged
      .padding(context.tokens.space(stack.padding))
      .placed(in: slot, growing: stack.grow == true, alignment: contentAlignment)
      .background { fill }
      .clipShape(RoundedRectangle(cornerRadius: context.tokens.radius(stack.radius), style: .continuous))
  }

  @ViewBuilder private var arranged: some View {
    switch stack.axis {
    case .column:
      VStack(alignment: align.horizontal, spacing: spacing) { children }
    case .row:
      HStack(alignment: align.vertical, spacing: spacing) { children }
    case .layer:
      layered
    }
  }

  @ViewBuilder private var layered: some View {
    if let first = stack.children.first {
      NodeView(node: first, slot: inner, context: context)
        .overlay {
          ForEach(Array(stack.children.dropFirst().enumerated()), id: \.offset) { _, child in
            NodeView(node: child, slot: inner, context: context)
          }
        }
    }
  }

  private var inner: Slot {
    Slot(axis: stack.axis, align: align)
  }

  private var children: some View {
    ForEach(Array(stack.children.enumerated()), id: \.offset) { index, child in
      if isBetween, index > 0 {
        Spacer(minLength: gap)
      }
      NodeView(node: child, slot: inner, context: context)
    }
  }

  @ViewBuilder private var fill: some View {
    if renderingMode == .fullColor, let color = context.tokens.swiftUIColor(stack.fill) {
      color
    }
  }

  private var align: StackAlign {
    stack.align ?? .start
  }

  private var isBetween: Bool {
    stack.justify == .between
  }

  private var gap: CGFloat {
    context.tokens.space(stack.gap)
  }

  private var spacing: CGFloat {
    isBetween ? 0 : gap
  }

  private var contentAlignment: Alignment {
    let justify = stack.justify ?? .start
    switch stack.axis {
    case .column: return Alignment(horizontal: align.horizontal, vertical: justify.vertical)
    case .row: return Alignment(horizontal: justify.horizontal, vertical: align.vertical)
    case .layer: return .center
    }
  }
}
