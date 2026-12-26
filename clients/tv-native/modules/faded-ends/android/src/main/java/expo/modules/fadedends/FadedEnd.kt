package expo.modules.fadedends

import android.animation.ValueAnimator
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Shader
import android.view.animation.DecelerateInterpolator

/** One end of a [FadedEndsView]: how far it is erased, and the gradient that erases it. */
class FadedEnd(private val view: FadedEndsView, private val towardsRight: Boolean) {
  private val eraser = Paint().apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_OUT) }
  private var from = 0f
  private var to = 0f
  private var target = 0f
  private var strength = 0f
  private var glide: ValueAnimator? = null

  val shows: Boolean
    get() = strength > 0f && to > from

  /** Erases this end, or brings it back: at once before the box is on screen, over its `ms` after. */
  fun fade(fades: Boolean) {
    val next = if (fades) 1f else 0f
    if (next == target) {
      return
    }
    target = next
    glide?.cancel()
    if (!view.isAttachedToWindow) {
      reach(next)
      return
    }
    glide = ValueAnimator.ofFloat(strength, next).apply {
      duration = view.ms
      interpolator = DecelerateInterpolator()
      addUpdateListener { reach(it.animatedValue as Float) }
      start()
    }
  }

  /** Lays the gradient of `stops` along the end of a box `width` pixels wide. */
  fun shade(stops: List<FadeStop>, width: Int) {
    if (stops.size < 2 || width == 0) {
      return
    }
    val depth = stops.last().y
    val length = depth * view.resources.displayMetrics.density
    val edge = if (towardsRight) 0f else width.toFloat()
    val inner = if (towardsRight) length else width - length
    from = minOf(edge, inner)
    to = maxOf(edge, inner)
    eraser.shader = LinearGradient(
      edge,
      0f,
      inner,
      0f,
      IntArray(stops.size) { Color.argb((stops[it].left * OPAQUE).toInt(), 0, 0, 0) },
      FloatArray(stops.size) { stops[it].y / depth },
      Shader.TileMode.CLAMP,
    )
  }

  fun erase(canvas: Canvas) {
    if (shows) {
      canvas.drawRect(from, 0f, to, view.height.toFloat(), eraser)
    }
  }

  private fun reach(next: Float) {
    strength = next
    eraser.alpha = (next * OPAQUE).toInt()
    view.invalidate()
  }

  private companion object {
    const val OPAQUE = 255
  }
}
