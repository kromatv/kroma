import ExpoModulesCore

public final class GlFilmModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GlFilm")

    Function("keep") { (bytes: Data) -> Int in
      Int(bytes.withUnsafeBytes { glfilm_keep($0.baseAddress, $0.count) })
    }

    Function("drop") { (film: Int) in
      glfilm_drop(Int32(film))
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
