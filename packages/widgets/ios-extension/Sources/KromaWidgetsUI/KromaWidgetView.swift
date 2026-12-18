import SwiftUI
import WidgetKit

struct KromaWidgetView: View {
  let entry: KromaEntry

  var body: some View {
    switch entry.content {
    case .drawn(let widget):
      DrawnWidgetView(widget: widget)
    case .empty(let tokens):
      EmptyStateView(tokens: tokens)
    }
  }
}

struct DrawnWidgetView: View {
  let widget: DrawnWidget
  @Environment(\.widgetFamily) private var family
  @Environment(\.widgetRenderingMode) private var renderingMode

  var body: some View {
    content
      .privacySensitive(family.isAccessory)
      .widgetURL(widget.family.href.flatMap(URL.init(string:)))
      .containerBackground(background, for: .widget)
  }

  @ViewBuilder private var content: some View {
    if family == .accessoryInline {
      Text(widget.family.content.texts.joined(separator: " "))
    } else {
      NodeView(
        node: widget.family.content.withoutFill,
        slot: .root,
        context: RenderContext(tokens: widget.tokens, images: widget.images)
      )
    }
  }

  private var background: Color {
    let name = widget.family.background ?? widget.family.content.fill
    guard renderingMode == .fullColor, let color = widget.tokens.swiftUIColor(name) else {
      return .clear
    }
    return color
  }
}

struct EmptyStateView: View {
  private static let homeMarkSize = 36.0
  private static let accessoryMarkSize = 24.0

  let tokens: Tokens?
  @Environment(\.widgetFamily) private var family

  var body: some View {
    MarkView(size: family.isAccessory ? Self.accessoryMarkSize : Self.homeMarkSize, tint: tokens.amber)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .containerBackground(tokens.ground, for: .widget)
  }
}

extension WidgetFamily {
  var isAccessory: Bool {
    [.accessoryCircular, .accessoryRectangular, .accessoryInline].contains(self)
  }
}

extension ResolvedNode {
  var fill: String? {
    guard case .stack(let stack) = self else {
      return nil
    }
    return stack.fill
  }

  var withoutFill: ResolvedNode {
    guard case .stack(var stack) = self else {
      return self
    }
    stack.fill = nil
    return .stack(stack)
  }
}
