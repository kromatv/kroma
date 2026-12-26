package expo.modules.fadedends

import android.content.Context
import android.graphics.Canvas
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/**
 * A box that cuts what it holds at its edges and dissolves its left and right
 * ends: what it holds is drawn into a layer of the GPU, then a gradient erases
 * the ends of that layer, so whatever is behind the box shows there.
 */
class FadedEndsView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  val left = FadedEnd(this, towardsRight = true)
  val right = FadedEnd(this, towardsRight = false)
  var ms = 0L

  var stops: List<FadeStop> = emptyList()
    set(next) {
      field = next
      shade()
    }

  init {
    clipChildren = false
    clipToPadding = false
  }

  override fun onSizeChanged(width: Int, height: Int, oldWidth: Int, oldHeight: Int) {
    super.onSizeChanged(width, height, oldWidth, oldHeight)
    shade()
  }

  override fun dispatchDraw(canvas: Canvas) {
    val before = canvas.save()
    canvas.clipRect(0, 0, width, height)
    if (left.shows || right.shows) {
      canvas.saveLayer(0f, 0f, width.toFloat(), height.toFloat(), null)
      super.dispatchDraw(canvas)
      left.erase(canvas)
      right.erase(canvas)
    } else {
      super.dispatchDraw(canvas)
    }
    canvas.restoreToCount(before)
  }

  private fun shade() {
    left.shade(stops, width)
    right.shade(stops, width)
    invalidate()
  }
}
