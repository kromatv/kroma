package expo.modules.glfilm

import android.opengl.GLES20
import android.os.Handler
import android.os.HandlerThread
import android.os.Process
import android.view.Choreographer
import android.util.Log
import android.view.Surface
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** For how long the thread of the app waits for a picture that is being drawn, when its window goes. */
private const val LEAVE_MS = 250L

internal interface Hall {
  /** Asks for a window of that size, which the screen makes as large as itself. */
  fun resize(wide: Int, tall: Int)

  fun isReady()

  fun isOver()

  fun isLost()
}

/** Draws a film on a thread of its own, so that a slow chip never holds the app. What goes wrong there loses the film. */
internal class Projector(
  private val film: Int,
  private val timeline: Timeline,
  private val hall: Hall,
) {
  private val thread = HandlerThread("GlFilm", Process.THREAD_PRIORITY_DISPLAY).apply { start() }
  private val hand = Handler(thread.looper)
  private val tick = Choreographer.FrameCallback { nanos -> attempt { draw(nanos) } }

  @Volatile
  private var wanted: Surface? = null
  @Volatile
  private var isShown = false
  @Volatile
  private var isClosed = false

  private var stage: Stage? = null
  private var reel = 0L
  private var fitted = intArrayOf(0, 0)
  private var size = intArrayOf(0, 0)
  private var isReady = false
  private var isOver = false
  private var isLost = false

  fun show(surface: Surface, wide: Int, tall: Int) {
    wanted = surface
    hand.post { attempt { enter(surface, intArrayOf(wide, tall)) } }
  }

  /** The window is about to go. */
  fun hide() {
    wanted = null
    val isDrawnOn = isShown
    val left = CountDownLatch(1)
    hand.post {
      runCatching(::leave)
      left.countDown()
    }
    val before = System.nanoTime()
    val isLeft = !isDrawnOn || left.await(LEAVE_MS, TimeUnit.MILLISECONDS)
    Log.i("IntroLab", "hide waited ${(System.nanoTime() - before) / 1000000} ms left=$isLeft")
  }

  fun play() {
    hand.post { attempt { ask() } }
  }

  fun close() {
    isClosed = true
    hand.post {
      runCatching(::end)
      thread.quitSafely()
    }
  }

  private fun attempt(work: () -> Unit) {
    if (isLost) {
      return
    }
    try {
      work()
    } catch (cause: RuntimeException) {
      Log.i("IntroLab", "lost: $cause")
      isLost = true
      hall.isLost()
    }
  }

  private fun enter(surface: Surface, asked: IntArray) {
    val stage = stage ?: Stage().also { stage = it }
    if (reel == 0L) {
      open(asked)
    }
    size = asked
    if (!fitted.contentEquals(asked)) {
      hall.resize(fitted[0], fitted[1])
    } else if (wanted === surface && surface.isValid) {
      stage.enter(surface)
      isShown = true
      ask()
    }
  }

  private fun open(asked: IntArray) {
    val lab = labAsks()
    Log.i("IntroLab", "opens asked=$lab")
    if (lab == "abort") Process.sendSignal(Process.myTid(), 6)
    if (lab == "sleep") Thread.sleep(8000)
    check(lab != "throw") { "the lab" }
    reel = Reels.open(film)
    check(reel != 0L) { "The chip refused the film" }
    fitted = asked.clone()
    val before = System.nanoTime()
    check(isClosed || Reels.fit(reel, fitted)) { "The chip is too slow" }
    Log.i("IntroLab", "fit ${asked[0]} x ${asked[1]} to ${fitted[0]} x ${fitted[1]} in ${(System.nanoTime() - before) / 1000000} ms closed=$isClosed")
  }

  private fun ask() {
    val frames = Choreographer.getInstance()
    frames.removeFrameCallback(tick)
    if (isShown) {
      frames.postFrameCallback(tick)
    }
  }

  private fun draw(nanos: Long) {
    val wasLast = Reels.draw(reel, timeline.secondsAt(nanos), timeline.freed, size[0], size[1])
    if (!timeline.plays) {
      showWhatIsUnder()
    }
    isShown = stage?.show() == true
    tell(wasLast)
    if (timeline.plays && !isOver) {
      ask()
    }
  }

  private fun showWhatIsUnder() {
    GLES20.glClearColor(0f, 0f, 0f, 0f)
    GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
  }

  private fun tell(wasLast: Boolean) {
    if (!isReady) {
      isReady = true
      Log.i("IntroLab", "first frame")
      if (labAsks() == "draw") Process.sendSignal(Process.myTid(), 11)
      hall.isReady()
    }
    if (wasLast && !isOver) {
      isOver = true
      Log.i("IntroLab", "over")
      hall.isOver()
    }
  }

  private fun leave() {
    isShown = false
    stage?.leave()
  }

  private fun end() {
    Log.i("IntroLab", "end")
    leave()
    Choreographer.getInstance().removeFrameCallback(tick)
    if (reel != 0L) {
      Reels.close(reel)
    }
    stage?.close()
  }
}

internal fun labAsks(): String =
  Runtime.getRuntime().exec(arrayOf("getprop", "debug.kroma.film")).inputStream.bufferedReader().readText().trim()

internal object LabWatch {
  private val main = Handler(android.os.Looper.getMainLooper())
  @Volatile
  private var slowest = 0L

  fun start() {
    if (slowest > 0L) return
    slowest = 1L
    kotlin.concurrent.thread(name = "LabWatch") {
      while (true) {
        val asked = System.nanoTime()
        val heard = CountDownLatch(1)
        main.post { heard.countDown() }
        heard.await()
        val held = (System.nanoTime() - asked) / 1000000
        if (held > 100L) Log.i("IntroLab", "main thread held $held ms")
        Thread.sleep(20)
      }
    }
  }
}
