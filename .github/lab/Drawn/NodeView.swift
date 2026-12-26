import SwiftUI

struct NodeView: View {
  let node: ResolvedNode
  let slot: Slot
  let context: RenderContext

  var body: some View {
    switch node {
    case .stack(let stack):
      StackView(stack: stack, slot: slot, context: context)
    case .text(let text):
      TextView(node: text, slot: slot, tokens: context.tokens)
    case .image(let image):
      ArtworkView(node: image, slot: slot, context: context)
    case .progress(let progress):
      ProgressBar(node: progress, slot: slot, tokens: context.tokens)
    case .spacer(let spacer):
      SpacerView(node: spacer, slot: slot, tokens: context.tokens)
    case .mark(let mark):
      MarkView(size: mark.size, tint: context.tokens.amber).placed(in: slot)
    case .link(let link):
      LinkView(node: link, slot: slot, context: context)
    }
  }
}

struct LinkView: View {
  let node: LinkNode<String, ResolvedNode>
  let slot: Slot
  let context: RenderContext

  var body: some View {
    if let destination = URL(string: node.href) {
      Link(destination: destination) {
        NodeView(node: node.child, slot: slot, context: context)
      }
    } else {
      NodeView(node: node.child, slot: slot, context: context)
    }
  }
}
