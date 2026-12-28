package expo.modules.glfilm

import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class GlFilmModule : Module() {
  /** A file of this build of the app alone. */
  private val starts by lazy {
    val app = requireNotNull(appContext.reactContext)
    val build = app.packageManager.getPackageInfo(app.packageName, 0).lastUpdateTime
    File(app.noBackupFilesDir, "gl-film-$build").path
  }

  override fun definition() = ModuleDefinition {
    Name("GlFilm")

    Function("keep") { bytes: ByteArray -> Reels.keep(bytes) }

    Function("drop") { film: Int -> Reels.drop(film) }

    Function("lostStarts") {
      Reels.lostStarts(starts).also { android.util.Log.i("IntroLab", "lost starts $it") }
    }

    Function("setLostStarts") { lost: Int ->
      val before = System.nanoTime()
      Reels.setLostStarts(starts, lost)
      android.util.Log.i("IntroLab", "set lost starts $lost in ${(System.nanoTime() - before) / 1000} us")
    }

    AsyncFunction("takeLaunchScreen").Coroutine { ->
      appContext.currentActivity?.takesLaunchScreen()
    }.runOnQueue(Queues.MAIN)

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
