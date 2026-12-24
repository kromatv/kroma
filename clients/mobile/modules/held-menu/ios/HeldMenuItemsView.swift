import ExpoModulesCore
import UIKit

struct HeldAction: Record {
  @Field var id = ""
  @Field var label = ""
  @Field var symbol = ""
}

struct HeldGroup: Record {
  @Field var row = false
  @Field var actions: [HeldAction] = []
}

final class HeldMenuItemsView: ExpoView {
  let onPick = EventDispatcher()
  var groups: [HeldGroup] = [] {
    didSet { menu?.redraw() }
  }

  private weak var menu: HeldMenuView?

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window != nil {
      menu = menuAround()
      menu?.items = self
    }
  }

  func elements() -> [UIMenuElement] {
    groups.map { group in
      let menu = UIMenu(options: .displayInline, children: group.actions.map(entry))
      menu.preferredElementSize = group.row ? .medium : .large
      return menu
    }
  }

  private func entry(_ action: HeldAction) -> UIAction {
    UIAction(title: action.label, image: UIImage(systemName: action.symbol)) { [weak self] _ in
      self?.onPick(["id": action.id])
    }
  }

  private func menuAround() -> HeldMenuView? {
    var around = superview
    while let view = around {
      if let menu = view as? HeldMenuView {
        return menu
      }
      around = view.superview
    }
    return nil
  }
}
