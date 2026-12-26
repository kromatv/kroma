package expo.modules.glfilm

import android.opengl.GLES20
import android.opengl.GLSurfaceView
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
    if (!Reels.fit(reel, best)) {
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
  }

  private fun showWhatIsUnder() {
    GLES20.glClearColor(0f, 0f, 0f, 0f)
    GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
  }

  private fun tell(wasLast: Boolean) {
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
