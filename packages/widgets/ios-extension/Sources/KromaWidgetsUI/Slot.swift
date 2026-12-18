import SwiftUI

struct Slot {
  let axis: StackAxis?
  let align: StackAlign

  static let root = Slot(axis: nil, align: .stretch)

  func fillsWidth(growing: Bool) -> Bool {
    switch axis {
    case nil, .layer: true
    case .column: align == .stretch
    case .row: growing
    }
  }

  func fillsHeight(growing: Bool) -> Bool {
    switch axis {
    case nil, .layer: true
    case .column: growing
    case .row: align == .stretch
    }
  }

  var childAlignment: Alignment {
    switch axis {
    case nil, .layer: .center
    case .column: Alignment(horizontal: align.horizontal, vertical: .center)
    case .row: Alignment(horizontal: .center, vertical: align.vertical)
    }
  }
}

extension View {
  func placed(in slot: Slot, growing: Bool = false, alignment: Alignment? = nil) -> some View {
    frame(
      maxWidth: slot.fillsWidth(growing: growing) ? .infinity : nil,
      maxHeight: slot.fillsHeight(growing: growing) ? .infinity : nil,
      alignment: alignment ?? slot.childAlignment
    )
  }
}
