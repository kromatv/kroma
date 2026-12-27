package expo.modules.glfilm

import android.content.Context
import android.graphics.PixelFormat
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

class GlFilmView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onReady by EventDispatcher()
  private val onEnd by EventDispatcher()
  private val onFail by EventDispatcher()

  private val timeline = Timeline()
  private var film = 0
  private var projector: Projector? = null
  private var screen: SurfaceView? = null

  private val hall = object : Hall {
    override fun resize(wide: Int, tall: Int) {
      post { screen?.holder?.setFixedSize(wide, tall) }
    }

    override fun isReady() {
      post { onReady(emptyMap()) }
    }

    override fun isOver() {
      post { onEnd(emptyMap()) }
    }

    override fun isLost() {
      post { onFail(emptyMap()) }
    }
  }

  private val window = object : SurfaceHolder.Callback {
    override fun surfaceCreated(holder: SurfaceHolder) = Unit

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, wide: Int, tall: Int) {
      val opened = projector ?: Projector(film, timeline, hall).also { projector = it }
      opened.show(holder.surface, wide, tall)
    }

    override fun surfaceDestroyed(holder: SurfaceHolder) {
      projector?.hide()
    }
  }

  fun show(film: Int) {
    screen?.let { removeView(it) }
    close()
    this.film = film
    val fresh = SurfaceView(context).apply {
      setZOrderOnTop(true)
      holder.setFormat(PixelFormat.TRANSLUCENT)
      holder.addCallback(window)
    }
    screen = fresh
    addView(fresh, MATCH_PARENT, MATCH_PARENT)
  }

  fun cue(begun: Double) {
    timeline.cue(begun)
    projector?.play()
  }

  fun letEnd() = timeline.letEnd()

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    close()
  }

  private fun close() {
    projector?.close()
    projector = null
  }
}
