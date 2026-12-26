@_exported import UIKit

public final class AppContext {}

public final class EventDispatcher {
  public static var heard: (() -> Void)?

  public init() {}

  public func callAsFunction() {
    Self.heard?()
  }
}

open class ExpoView: UIView {
  public required init(appContext: AppContext? = nil) {
    super.init(frame: .zero)
  }

  @available(*, unavailable)
  public required init?(coder: NSCoder) {
    fatalError()
  }
}
