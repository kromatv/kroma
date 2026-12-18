package expo.modules.kromawidgets

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.runtime.staticCompositionLocalOf
import java.io.File
import kotlin.math.abs
import kotlin.math.roundToInt

private const val ASPECT_TOLERANCE = 0.01

internal data class Frame(val widthDp: Double, val heightDp: Double)

internal val LocalWidgetImages = staticCompositionLocalOf<WidgetImages> { error("no widget images") }

internal fun sampleSize(width: Int, height: Int, targetWidth: Int, targetHeight: Int): Int {
  var size = 1
  while (width / (size * 2) >= targetWidth && height / (size * 2) >= targetHeight) {
    size *= 2
  }
  return size
}

private fun decodeSampled(file: File, width: Int, height: Int): Bitmap? {
  val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
  BitmapFactory.decodeFile(file.path, bounds)
  if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
    return null
  }
  val sample = sampleSize(bounds.outWidth, bounds.outHeight, width, height)
  val options = BitmapFactory.Options().apply { inSampleSize = sample }
  return BitmapFactory.decodeFile(file.path, options)
}

private fun cropToAspect(bitmap: Bitmap, aspect: Double): Bitmap {
  val current = bitmap.width.toDouble() / bitmap.height
  if (abs(current - aspect) < ASPECT_TOLERANCE) {
    return bitmap
  }
  val width = if (current > aspect) (bitmap.height * aspect).roundToInt() else bitmap.width
  val height = if (current > aspect) bitmap.height else (bitmap.width / aspect).roundToInt()
  return Bitmap.createBitmap(bitmap, (bitmap.width - width) / 2, (bitmap.height - height) / 2, width, height)
}

internal class WidgetImages(private val files: WidgetFiles, private val density: Float) {
  fun load(source: String, frame: Frame, look: ImageLook): Bitmap? {
    val file = files.image(source)?.takeIf { it.isFile } ?: return null
    val decoded = decodeSampled(file, px(frame.widthDp), px(frame.heightDp)) ?: return null
    val aspect = look.aspect
    return if (aspect != null && look.width == null && look.fit == Fit.COVER) cropToAspect(decoded, aspect) else decoded
  }

  private fun px(dp: Double): Int = (dp * density).roundToInt().coerceAtLeast(1)
}
