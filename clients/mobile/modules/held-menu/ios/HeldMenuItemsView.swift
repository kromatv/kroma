import ExpoModulesCore
import UIKit

struct HeldAction: Record {
  @Field var id = ""
  @Field var label = ""
  @Field var symbol: String?
  @Field var danger = false
  @Field var disabled = false
  @Field var checked = false
  @Field var stays = false
  @Field var groups: [HeldGroup] = []

  var image: UIImage? {
    symbol.flatMap { UIImage(systemName: $0) }
  }

  var attributes: UIMenuElement.Attributes {
    var attributes: UIMenuElement.Attributes = []
    if danger {
      attributes.insert(.destructive)
    }
    if disabled {
      attributes.insert(.disabled)
    }
    if stays {
      attributes.insert(.keepsMenuPresented)
    }
    return attributes
  }
}

struct HeldGroup: Record {
  @Field var label = ""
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
    sections(groups)
  }

  private func sections(_ groups: [HeldGroup]) -> [UIMenuElement] {
    groups.map { group in
      let menu = UIMenu(
        title: group.label,
        options: .displayInline,
        children: group.actions.map(element)
      )
      menu.preferredElementSize = group.row ? .medium : .large
      return menu
    }
  }

  private func element(_ action: HeldAction) -> UIMenuElement {
    if action.groups.isEmpty {
      return entry(action)
    }
    return UIMenu(
      title: action.label,
      image: action.image,
      identifier: UIMenu.Identifier(action.id),
      children: sections(action.groups)
    )
  }

  private func entry(_ action: HeldAction) -> UIAction {
    UIAction(
      title: action.label,
      image: action.image,
      attributes: action.attributes,
      state: action.checked ? .on : .off
    ) { [weak self] _ in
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
