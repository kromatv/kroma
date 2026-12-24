import ExpoModulesCore
import UIKit

final class HeldMenuView: ExpoView, UIContextMenuInteractionDelegate {
  let onHold = EventDispatcher()
  var fill = UIColor.clear
  var corner = 0.0
  weak var items: HeldMenuItemsView? {
    didSet { answer() }
  }

  private lazy var interaction = UIContextMenuInteraction(delegate: self)
  private var waiting: (([UIMenuElement]) -> Void)?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    addInteraction(interaction)
  }

  func redraw() {
    interaction.updateVisibleMenu { [weak self] _ in
      UIMenu(children: self?.elements() ?? [])
    }
  }

  func contextMenuInteraction(
    _: UIContextMenuInteraction,
    configurationForMenuAtLocation _: CGPoint
  ) -> UIContextMenuConfiguration? {
    onHold()
    return UIContextMenuConfiguration(identifier: nil, previewProvider: nil) { [weak self] _ in
      UIMenu(children: self?.elements() ?? [])
    }
  }

  func contextMenuInteraction(
    _: UIContextMenuInteraction,
    configuration _: UIContextMenuConfiguration,
    highlightPreviewForItemWithIdentifier _: any NSCopying
  ) -> UITargetedPreview? {
    lifted()
  }

  func contextMenuInteraction(
    _: UIContextMenuInteraction,
    configuration _: UIContextMenuConfiguration,
    dismissalPreviewForItemWithIdentifier _: any NSCopying
  ) -> UITargetedPreview? {
    lifted()
  }

  private func lifted() -> UITargetedPreview? {
    guard window != nil else {
      return nil
    }
    let look = UIPreviewParameters()
    look.backgroundColor = fill
    look.visiblePath = UIBezierPath(roundedRect: bounds, cornerRadius: corner)
    return UITargetedPreview(view: self, parameters: look)
  }

  private func elements() -> [UIMenuElement] {
    if let items {
      return items.elements()
    }
    return [
      UIDeferredMenuElement.uncached { [weak self] done in
        self?.waiting = done
        self?.answer()
      }
    ]
  }

  private func answer() {
    guard let items, let waiting else {
      return
    }
    self.waiting = nil
    waiting(items.elements())
  }
}
