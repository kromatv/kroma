import ExpoModulesCore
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
    fresh.rootViewController = home
    fresh.makeKeyAndVisible()
    let view = GlFilmView(appContext: nil)
    var told = 0
    EventDispatcher.heard = {
      told += 1
      say("news \(told)")
      guard told == 1 else { return }
      view.timeline.cue(Date().timeIntervalSince1970 * 1000)
      view.timeline.letEnd()
    }
    view.bounds = CGRect(origin: .zero, size: home.view.bounds.size)
    view.center = home.view.center
    view.show(film)
    home.view.addSubview(view)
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
