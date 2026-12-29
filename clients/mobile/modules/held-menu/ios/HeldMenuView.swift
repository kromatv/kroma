import ExpoModulesCore
import UIKit

final class HeldMenuView: ExpoView, UIContextMenuInteractionDelegate {
  let onHold = EventDispatcher()
  let onOpenChange = EventDispatcher()
  var fill = UIColor.clear
  var corner = 0.0
  var rim = 0.0
  var look = UIUserInterfaceStyle.unspecified
  weak var items: HeldMenuItemsView? {
    didSet { answer() }
  }

  private static let root = UIMenu.Identifier("held")

  private lazy var interaction = UIContextMenuInteraction(delegate: self)
  private lazy var impact = UIImpactFeedbackGenerator(style: .medium)
  private var waiting: (([UIMenuElement]) -> Void)?
  private var beneath: [UIView] = []
  private var arrivals: NSKeyValueObservation?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    addInteraction(interaction)
  }

  func redraw() {
    interaction.updateVisibleMenu { [weak self] shown in
      self?.menu().named(shown.identifier) ?? shown
    }
  }

  func contextMenuInteraction(
    _: UIContextMenuInteraction,
    configurationForMenuAtLocation _: CGPoint
  ) -> UIContextMenuConfiguration? {
    onHold()
    impact.prepare()
    beneath = window?.subviews ?? []
    return UIContextMenuConfiguration(identifier: nil, previewProvider: nil) { [weak self] _ in
      self?.menu()
    }
  }

  func contextMenuInteraction(
    _: UIContextMenuInteraction,
    willDisplayMenuFor _: UIContextMenuConfiguration,
    animator: (any UIContextMenuInteractionAnimating)?
  ) {
    dressArrivals(until: animator)
    impact.impactOccurred()
    onOpenChange(["open": true])
  }

  func contextMenuInteraction(
    _: UIContextMenuInteraction,
    willEndFor _: UIContextMenuConfiguration,
    animator: (any UIContextMenuInteractionAnimating)?
  ) {
    arrivals = nil
    beneath = []
    guard let animator else {
      onOpenChange(["open": false])
      return
    }
    animator.addCompletion { [weak self] in
      self?.onOpenChange(["open": false])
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
    let shape = UIPreviewParameters()
    shape.backgroundColor = fill
    shape.visiblePath = UIBezierPath(
      roundedRect: bounds.insetBy(dx: -rim, dy: -rim), cornerRadius: corner)
    if fill.cgColor.alpha == 0 {
      shape.shadowPath = UIBezierPath()
    }
    return UITargetedPreview(view: self, parameters: shape)
  }

  private func dressArrivals(until animator: (any UIContextMenuInteractionAnimating)?) {
    guard let window, window.traitCollection.userInterfaceStyle != look else {
      return
    }
    arrivals = window.layer.observe(\.sublayers) { [weak self] _, _ in
      self?.dress()
    }
    animator?.addAnimations { [weak self] in
      self?.dress()
      self?.arrivals = nil
    }
  }

  private func dress() {
    for view in window?.subviews ?? [] where !beneath.contains(view) {
      view.overrideUserInterfaceStyle = look
    }
  }

  private func menu() -> UIMenu {
    UIMenu(identifier: Self.root, children: elements())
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

private extension UIMenu {
  func named(_ name: UIMenu.Identifier) -> UIMenu? {
    if identifier == name {
      return self
    }
    for case let menu as UIMenu in children {
      if let found = menu.named(name) {
        return found
      }
    }
    return nil
  }
}
