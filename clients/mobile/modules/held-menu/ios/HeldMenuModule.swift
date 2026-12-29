import ExpoModulesCore
import UIKit

public class HeldMenuModule: Module {
  public func definition() -> ModuleDefinition {
    Name("HeldMenu")

    View(HeldMenuView.self) {
      Events("onHold", "onOpenChange")

      Prop("fill") { (view: HeldMenuView, fill: UIColor?) in
        view.fill = fill ?? .clear
      }

      Prop("corner") { (view: HeldMenuView, corner: Double) in
        view.corner = corner
      }

      Prop("rim") { (view: HeldMenuView, rim: Double) in
        view.rim = rim
      }

      Prop("dark") { (view: HeldMenuView, dark: Bool) in
        view.look = dark ? .dark : .light
      }
    }

    View(HeldMenuItemsView.self) {
      Events("onPick")

      Prop("groups") { (view: HeldMenuItemsView, groups: [HeldGroup]) in
        view.groups = groups
      }
    }
  }
}
