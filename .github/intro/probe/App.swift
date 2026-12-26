import OpenGLES
import QuartzCore
import UIKit

func say(_ line: String) {
  FileHandle.standardError.write(Data("PROBE \(line)\n".utf8))
}

func shaders(_ data: Data) {
  guard let context = EAGLContext(api: .openGLES2), EAGLContext.setCurrent(context) else {
    say("no context")
    return
  }
  say("renderer \(String(cString: glGetString(GLenum(GL_RENDERER)))) \(String(cString: glGetString(GLenum(GL_VERSION))))")
  data.withUnsafeBytes { probe_film($0.baseAddress, $0.count) }
  EAGLContext.setCurrent(nil)
}

final class FilmView: UIView {
  let timeline = Timeline()
  let screen = CAEAGLLayer()
  var projector: Projector?
  var film: Int32 = 0

  override init(frame: CGRect) {
    super.init(frame: frame)
    screen.isOpaque = false
    layer.addSublayer(screen)
  }

  required init?(coder: NSCoder) { nil }

  override func layoutSubviews() {
    super.layoutSubviews()
    screen.frame = bounds
    guard projector == nil, !bounds.isEmpty else { return }
    say("layout \(bounds) scale \(traitCollection.displayScale)")
    let opened = Projector(film: film, screen: screen, timeline: timeline) { [weak self] news in
      DispatchQueue.main.async {
        say("news \(news)")
        guard let self, news == .ready else { return }
        self.timeline.cue(Date().timeIntervalSince1970 * 1000)
        self.timeline.letEnd()
      }
    }
    projector = opened
    opened.open(scale: traitCollection.displayScale)
  }
}

final class Scene: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
    guard let scene = scene as? UIWindowScene else { return }
    let name = UIDevice.current.userInterfaceIdiom == .tv ? "tv" : "phone"
    guard let data = try? Data(contentsOf: Bundle.main.url(forResource: name, withExtension: "film")!) else { return }
    let film = data.withUnsafeBytes { glfilm_keep($0.baseAddress, $0.count) }
    say("film \(film) of \(data.count) bytes")
    shaders(data)
    let fresh = UIWindow(windowScene: scene)
    let home = UIViewController()
    home.view.backgroundColor = .systemTeal
    let view = FilmView(frame: home.view.bounds)
    view.film = film
    view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    home.view.addSubview(view)
    fresh.rootViewController = home
    fresh.makeKeyAndVisible()
    window = fresh
  }
}

@main
final class App: UIResponder, UIApplicationDelegate {
  func application(
    _ application: UIApplication, configurationForConnecting session: UISceneSession,
    options: UIScene.ConnectionOptions
  ) -> UISceneConfiguration {
    let made = UISceneConfiguration(name: nil, sessionRole: session.role)
    made.delegateClass = Scene.self
    return made
  }
}
