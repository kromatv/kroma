import ExpoModulesCore

public final class GlFilmModule: Module {
  /// A file of this build of the app alone, in the one place that an Apple TV keeps from one start to the next.
  private static let starts: String = {
    let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? ""
    return URL.cachesDirectory.appending(path: "gl-film-\(build)").path
  }()

  public func definition() -> ModuleDefinition {
    Name("GlFilm")

    Function("keep") { (bytes: Data) -> Int in
      Int(bytes.withUnsafeBytes { glfilm_keep($0.baseAddress, $0.count) })
    }

    Function("drop") { (film: Int) in
      glfilm_drop(Int32(film))
    }

    Function("lostStarts") { () -> Int in
      Int(glfilm_lost_starts(Self.starts))
    }

    Function("setLostStarts") { (lost: Int) in
      glfilm_set_lost_starts(Self.starts, Int32(lost))
    }

    View(GlFilmView.self) {
      Events("onReady", "onEnd", "onFail")

      Prop("film") { (view: GlFilmView, film: Int) in
        view.show(Int32(film))
      }

      Prop("begun") { (view: GlFilmView, begun: Double) in
        view.timeline.cue(begun)
      }

      Prop("mayEnd") { (view: GlFilmView, mayEnd: Bool) in
        if mayEnd {
          view.timeline.letEnd()
        }
      }
    }
  }
}
