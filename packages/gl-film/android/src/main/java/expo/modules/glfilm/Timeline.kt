package expo.modules.glfilm

import android.os.SystemClock
import java.util.concurrent.TimeUnit

/** The clock of a film, which stands on the first frame until it is cued. */
internal class Timeline {
  @Volatile
  private var begun: Long? = null
  @Volatile
  private var end: Long? = null
  private var cued = 0.0

  val plays: Boolean
    get() = begun != null

  /** For how long it has played at that time, on the clock of the screen's frames. */
  fun secondsAt(nanos: Long): Double = since(TimeUnit.NANOSECONDS.toMillis(nanos)).coerceAtLeast(0.0)

  /** For how long it had played when it was let go to its end. */
  val freed: Double
    get() = end?.let(::since) ?: Double.POSITIVE_INFINITY

  /** Plays as if the film had begun at that time, in milliseconds since 1970. Zero cues nothing. */
  fun cue(at: Double) {
    if (at <= 0 || at == cued) {
      return
    }
    cued = at
    val gone = (System.currentTimeMillis() - at).coerceAtLeast(0.0)
    begun = SystemClock.uptimeMillis() - gone.toLong()
  }

  /** Lets the film go on past its rest, from now on. */
  fun letEnd() {
    end = end ?: SystemClock.uptimeMillis()
  }

  private fun since(time: Long) = begun?.let { (time - it) / 1000.0 } ?: 0.0
}
