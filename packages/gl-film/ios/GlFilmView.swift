import ExpoModulesCore

/// Plays a film on a layer of its own. It must not touch the chip while the app is in the background,
/// or the system ends the app.
final class GlFilmView: ExpoView {
  let timeline = Timeline()

  private let onReady = EventDispatcher()
  private let onEnd = EventDispatcher()
  private let onFail = EventDispatcher()

  private let screen = CAEAGLLayer()
  private var film: Int32 = 0
  private var projector: Projector?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    screen.isOpaque = false
    layer.addSublayer(screen)
    let center = NotificationCenter.default
    center.addObserver(self, selector: #selector(rest), name: UIApplication.didEnterBackgroundNotification, object: nil)
    center.addObserver(self, selector: #selector(wake), name: UIApplication.willEnterForegroundNotification, object: nil)
  }

  deinit {
    projector?.close()
  }

  func show(_ film: Int32) {
    told("IntroLab show %d, bounds %.0f x %.0f, state %d", film, bounds.width, bounds.height, UIApplication.shared.applicationState.rawValue)
    self.film = film
    projector?.close()
    projector = nil
    openIfAwake()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    fitScreen()
    openIfAwake()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    openIfAwake()
  }

  private func fitScreen() {
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    screen.frame = bounds
    CATransaction.commit()
  }

  private func openIfAwake() {
    open(isInBackground: UIApplication.shared.applicationState == .background)
  }

  private func open(isInBackground: Bool) {
    guard projector == nil, film > 0, !bounds.isEmpty, !isInBackground, let window else {
      return
    }
    told("IntroLab opens %d, bounds %.0f x %.0f", film, bounds.width, bounds.height)
    told("IntroLab before: layer %.0f x %.0f, scale %.2f", screen.bounds.width, screen.bounds.height, window.traitCollection.displayScale)
    fitScreen()
    let opened = Projector(film: film, screen: screen, timeline: timeline) { [weak self] news in
      DispatchQueue.main.async {
        self?.tell(news)
      }
    }
    projector = opened
    opened.open(scale: window.traitCollection.displayScale)
  }

  private func tell(_ news: Projector.News) {
    switch news {
    case .ready: onReady()
    case .over: onEnd()
    case .lost: onFail()
    }
  }

  @objc private func rest() {
    projector?.rest()
  }

  @objc private func wake() {
    projector?.wake()
    open(isInBackground: false)
  }
}
