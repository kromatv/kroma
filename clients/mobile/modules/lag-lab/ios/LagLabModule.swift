import ExpoModulesCore
import UIKit

public class LagLabModule: Module {
  private let meter = FrameMeter()
  private var driver: ScrollDriver?
  private var held: UIContextMenuInteraction?

  public func definition() -> ModuleDefinition {
    Name("LagLab")

    AsyncFunction("start") {
      self.meter.start()
    }.runOnQueue(.main)

    AsyncFunction("stop") { () -> [String: Any] in
      self.meter.stop()
    }.runOnQueue(.main)

    AsyncFunction("scroll") { (axis: String, speed: Double, ms: Double, promise: Promise) in
      guard let view = ScrollDriver.target(axis: axis) else {
        promise.resolve(["found": false])
        return
      }
      let driver = ScrollDriver(view: view, axis: axis, speed: speed, ms: ms) { travelled in
        promise.resolve([
          "found": true, "travelled": travelled,
          "content": axis == "x" ? view.contentSize.width : view.contentSize.height,
          "views": Self.count(view),
        ])
      }
      self.driver = driver
      driver.run()
    }.runOnQueue(.main)

    AsyncFunction("views") { () -> Int in
      UIApplication.shared.connectedScenes
        .compactMap { $0 as? UIWindowScene }
        .flatMap(\.windows)
        .reduce(0) { $0 + Self.count($1) }
    }.runOnQueue(.main)

    AsyncFunction("hold") { () -> Bool in
      guard let menu = HeldTile.first(), let view = menu.view else { return false }
      self.held = menu
      HeldTile.present(menu, at: CGPoint(x: view.bounds.midX, y: view.bounds.midY))
      return true
    }.runOnQueue(.main)

    AsyncFunction("menu") { () -> [String] in
      var titles: [String] = []
      self.held?.updateVisibleMenu { menu in
        titles += HeldTile.leaves(menu).map(\.title)
        return menu
      }
      return titles
    }.runOnQueue(.main)

    AsyncFunction("pick") { (at: Int) -> String in
      var picked = ""
      self.held?.updateVisibleMenu { menu in
        let leaves = HeldTile.leaves(menu)
        if picked.isEmpty, leaves.indices.contains(at) {
          picked = leaves[at].title
          leaves[at].performWithSender(nil, target: nil)
        }
        return menu
      }
      self.held?.dismissMenu()
      return picked
    }.runOnQueue(.main)

    Function("profileStart") { (hertz: Double) in
      KMLagProbe.startProfile(hertz)
    }

    Function("profileStop") { () -> String in
      let path = NSTemporaryDirectory() + "lag-profile.json"
      KMLagProbe.stopProfile(path)
      return "file://" + path
    }
  }

  static func count(_ view: UIView) -> Int {
    view.subviews.reduce(1) { $0 + count($1) }
  }
}

final class FrameMeter: NSObject {
  private var link: CADisplayLink?
  private var last: CFTimeInterval = 0
  private var began: CFTimeInterval = 0
  private var gaps: [Double] = []
  private var threads: [String: NSNumber] = [:]

  func start() {
    link?.invalidate()
    gaps = []
    last = 0
    began = CACurrentMediaTime()
    threads = KMLagProbe.threadMilliseconds()
    let link = CADisplayLink(target: self, selector: #selector(tick))
    link.add(to: .main, forMode: .common)
    self.link = link
  }

  func stop() -> [String: Any] {
    link?.invalidate()
    link = nil
    let wall = (CACurrentMediaTime() - began) * 1000
    let after = KMLagProbe.threadMilliseconds()
    var spent: [String: Double] = [:]
    for (name, value) in after {
      let used = value.doubleValue - (threads[name]?.doubleValue ?? 0)
      if used >= 1 {
        spent[name] = (used * 10).rounded() / 10
      }
    }
    return [
      "wall": wall.rounded(),
      "gaps": gaps,
      "threads": spent,
      "memory": KMLagProbe.footprintMegabytes().rounded(),
    ]
  }

  @objc private func tick(_ link: CADisplayLink) {
    let now = CACurrentMediaTime()
    if last > 0 {
      gaps.append(((now - last) * 10000).rounded() / 10)
    }
    last = now
  }
}

final class ScrollDriver: NSObject {
  private let view: UIScrollView
  private let horizontal: Bool
  private let speed: Double
  private let seconds: Double
  private let done: (Double) -> Void
  private var link: CADisplayLink?
  private var began: CFTimeInterval = 0
  private var last: CFTimeInterval = 0
  private var direction = 1.0
  private var travelled = 0.0

  init(view: UIScrollView, axis: String, speed: Double, ms: Double, done: @escaping (Double) -> Void) {
    self.view = view
    self.horizontal = axis == "x"
    self.speed = speed
    self.seconds = ms / 1000
    self.done = done
  }

  static func target(axis: String) -> UIScrollView? {
    let windows = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap(\.windows)
    var found: [UIScrollView] = []
    windows.forEach { collect($0, into: &found) }
    let fitting = found.filter { view in
      guard view.window != nil, !view.isHidden, view.isScrollEnabled else { return false }
      let frame = view.convert(view.bounds, to: nil)
      let seen = frame.intersection(UIScreen.main.bounds)
      guard seen.width > 200, seen.height > 60, shown(view) else { return false }
      return axis == "x"
        ? view.contentSize.width > view.bounds.width + 40 && seen.height < 500
        : view.contentSize.height > view.bounds.height + 100 && seen.height > 400
    }
    return fitting.max { a, b in a.contentSize.height < b.contentSize.height }
  }

  private static func shown(_ view: UIView) -> Bool {
    guard let window = view.window else { return false }
    let centre = CGPoint(x: UIScreen.main.bounds.midX, y: UIScreen.main.bounds.midY)
    let frame = view.convert(view.bounds, to: nil)
    let point = frame.contains(centre) ? centre : CGPoint(x: frame.midX, y: frame.midY)
    guard let hit = window.hitTest(point, with: nil) else { return false }
    return hit.isDescendant(of: view) || view.isDescendant(of: hit)
  }

  private static func collect(_ view: UIView, into found: inout [UIScrollView]) {
    if let scroller = view as? UIScrollView {
      found.append(scroller)
    }
    view.subviews.forEach { collect($0, into: &found) }
  }

  func run() {
    began = CACurrentMediaTime()
    last = began
    let link = CADisplayLink(target: self, selector: #selector(tick))
    link.add(to: .main, forMode: .common)
    self.link = link
  }

  @objc private func tick(_ link: CADisplayLink) {
    let now = CACurrentMediaTime()
    let step = min(now - last, 0.1) * speed * direction
    last = now
    var offset = view.contentOffset
    let limit = horizontal
      ? view.contentSize.width - view.bounds.width
      : view.contentSize.height - view.bounds.height + view.adjustedContentInset.bottom
    let current = Double(horizontal ? offset.x : offset.y)
    var next = current + step
    if next >= Double(limit) {
      next = Double(limit)
      direction = -1
    } else if next <= 0 {
      next = 0
      direction = 1
    }
    travelled += abs(next - current)
    if horizontal { offset.x = next } else { offset.y = next }
    view.contentOffset = offset
    if now - began >= seconds {
      link.invalidate()
      self.link = nil
      done(travelled.rounded())
    }
  }
}

enum HeldTile {
  static func first() -> UIContextMenuInteraction? {
    let windows = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap(\.windows)
    var found: [UIContextMenuInteraction] = []
    windows.forEach { collect($0, into: &found) }
    return found.first { menu in
      guard let view = menu.view, view.window != nil else { return false }
      let frame = view.convert(view.bounds, to: nil)
      return frame.width > 80 && frame.width < 220 && frame.minX >= 0 && frame.minY > 200
        && frame.maxY < UIScreen.main.bounds.height - 90
    }
  }

  static func present(_ menu: UIContextMenuInteraction, at point: CGPoint) {
    typealias Present = @convention(c) (AnyObject, Selector, CGPoint) -> Void
    let selector = NSSelectorFromString("_presentMenuAtLocation:")
    guard menu.responds(to: selector), let method = menu.method(for: selector) else { return }
    unsafeBitCast(method, to: Present.self)(menu, selector, point)
  }

  static func leaves(_ menu: UIMenu) -> [UIAction] {
    menu.children.flatMap { child -> [UIAction] in
      if let nested = child as? UIMenu { return leaves(nested) }
      return (child as? UIAction).map { [$0] } ?? []
    }
  }

  private static func collect(_ view: UIView, into found: inout [UIContextMenuInteraction]) {
    found += view.interactions.compactMap { $0 as? UIContextMenuInteraction }
    view.subviews.forEach { collect($0, into: &found) }
  }
}
