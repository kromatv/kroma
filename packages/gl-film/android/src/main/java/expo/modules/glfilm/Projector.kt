package expo.modules.glfilm

import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.util.Log
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10

internal interface Hall {
  /** Asks for a picture of that size, which the screen makes as large as itself. */
  fun resize(wide: Int, tall: Int)

  fun isReady()

  fun isOver()

  fun isLost()
}

/** Draws a film on the thread of its surface. */
internal class Projector(
  private val film: Int,
  private val timeline: Timeline,
  private val hall: Hall,
) : GLSurfaceView.Renderer {
  private var reel = 0L
  private var fitted: IntArray? = null
  private var size = intArrayOf(0, 0)
  private var frames = 0
  private var isOver = false
  private var second = -1
  private var drawn = 0
  private var slowest = 0L
  private var last = 0L

  override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
    close()
    reel = Reels.open(film)
    if (reel == 0L) {
      hall.isLost()
    }
  }

  override fun onSurfaceChanged(gl: GL10?, wide: Int, tall: Int) {
    size = intArrayOf(wide, tall)
    if (reel == 0L || fitted != null) {
      return
    }
    val best = size.clone()
    val before = System.nanoTime()
    val fits = Reels.fit(reel, best)
    Log.i("IntroLab", "fit $wide x $tall to ${best[0]} x ${best[1]}: $fits in ${(System.nanoTime() - before) / 1000000} ms on ${GLES20.glGetString(GLES20.GL_RENDERER)}")
    if (!fits) {
      close()
      hall.isLost()
      return
    }
    fitted = best
    if (!best.contentEquals(size)) {
      hall.resize(best[0], best[1])
    }
  }

  override fun onDrawFrame(gl: GL10?) {
    if (reel == 0L || !fitted.contentEquals(size)) {
      showWhatIsUnder()
      return
    }
    tell(Reels.draw(reel, timeline.seconds, timeline.freed, size[0], size[1]))
    if (!timeline.plays) {
      showWhatIsUnder()
    }
    count()
  }

  private fun count() {
    val now = System.nanoTime()
    if (last > 0L) slowest = maxOf(slowest, (now - last) / 1000000)
    last = now
    drawn++
    val at = timeline.seconds.toInt()
    if (at != second) {
      Log.i("IntroLab", "second $second: $drawn frames, slowest $slowest ms")
      second = at
      drawn = 0
      slowest = 0L
    }
  }

  private fun showWhatIsUnder() {
    GLES20.glClearColor(0f, 0f, 0f, 0f)
    GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
  }

  private fun tell(wasLast: Boolean) {
    if (wasLast && !isOver) Log.i("IntroLab", "over")
    if (frames == 0) Log.i("IntroLab", "first frame")
    if (frames++ == 0) {
      hall.isReady()
    }
    if (wasLast && !isOver) {
      isOver = true
      hall.isOver()
    }
  }

  private fun close() {
    if (reel != 0L) {
      Reels.close(reel)
      reel = 0L
    }
  }
}
