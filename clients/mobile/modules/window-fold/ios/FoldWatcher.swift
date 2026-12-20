import UIKit

final class FoldWatcher: UIView {
  private let onChange: (CGRect?) -> Void
  private var reported: CGRect??

  init(onChange: @escaping (CGRect?) -> Void) {
    self.onChange = onChange
    super.init(frame: .zero)
    isUserInteractionEnabled = false
    isOpaque = false
    backgroundColor = .clear
    accessibilityElementsHidden = true
    autoresizingMask = [.flexibleWidth, .flexibleHeight]
  }

  @available(*, unavailable)
  required init?(coder _: NSCoder) {
    fatalError("init(coder:) is not supported")
  }

  func attach(to window: UIWindow) {
    frame = window.bounds
    window.insertSubview(self, at: 0)
    setNeedsLayout()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    report()
  }

  private func report() {
    let fold = KMActiveFoldFrames(self).first.map { convert($0.cgRectValue, to: nil) }
    if reported != .some(fold) {
      reported = .some(fold)
      onChange(fold)
    }
  }
}
