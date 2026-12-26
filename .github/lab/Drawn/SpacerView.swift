import SwiftUI

struct SpacerView: View {
  let node: SpacerNode
  let slot: Slot
  let tokens: Tokens

  var body: some View {
    if let size = node.size {
      let length = tokens.space(size)
      Color.clear.frame(width: slot.axis == .row ? length : 0, height: slot.axis == .column ? length : 0)
    } else {
      Spacer(minLength: 0)
    }
  }
}
