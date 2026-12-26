package expo.modules.glfilm

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class GlFilmModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GlFilm")

    Function("keep") { bytes: ByteArray -> Reels.keep(bytes) }

    Function("drop") { film: Int -> Reels.drop(film) }

    View(GlFilmView::class) {
      Events("onReady", "onEnd", "onFail")

      Prop("film") { view: GlFilmView, film: Int -> view.show(film) }

      Prop("begun") { view: GlFilmView, begun: Double -> view.cue(begun) }

      Prop("mayEnd") { view: GlFilmView, mayEnd: Boolean ->
        if (mayEnd) {
          view.letEnd()
        }
      }
    }
  }
}
