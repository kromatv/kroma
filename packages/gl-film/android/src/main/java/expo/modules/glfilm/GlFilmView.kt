package expo.modules.glfilm

import android.content.Context
import android.graphics.PixelFormat
import android.opengl.GLSurfaceView
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

class GlFilmView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onReady by EventDispatcher()
  private val onEnd by EventDispatcher()
  private val onFail by EventDispatcher()

  private val timeline = Timeline()
  private var screen: GLSurfaceView? = null

  private val hall = object : Hall {
    override fun resize(wide: Int, tall: Int) {
      post { screen?.holder?.setFixedSize(wide, tall) }
    }

    override fun isReady() {
      post { onReady(emptyMap()) }
    }

    override fun isOver() {
      screen?.renderMode = GLSurfaceView.RENDERMODE_WHEN_DIRTY
      post { onEnd(emptyMap()) }
    }

    override fun isLost() {
      post { onFail(emptyMap()) }
    }
  }

  fun show(film: Int) {
    screen?.let { removeView(it) }
    val fresh = GLSurfaceView(context).apply {
      setEGLContextClientVersion(2)
      setEGLConfigChooser(PlainConfig)
      preserveEGLContextOnPause = true
      setZOrderOnTop(true)
      holder.setFormat(PixelFormat.TRANSLUCENT)
      setRenderer(Projector(film, timeline, hall))
      renderMode = modeNow()
    }
    screen = fresh
    addView(fresh, MATCH_PARENT, MATCH_PARENT)
  }

  fun cue(begun: Double) {
    timeline.cue(begun)
    screen?.renderMode = modeNow()
  }

  fun letEnd() = timeline.letEnd()

  private fun modeNow() =
    if (timeline.plays) GLSurfaceView.RENDERMODE_CONTINUOUSLY else GLSurfaceView.RENDERMODE_WHEN_DIRTY
}
