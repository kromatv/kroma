package expo.modules.iconshortcuts

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import androidx.annotation.DrawableRes
import androidx.core.content.ContextCompat
import androidx.core.graphics.createBitmap
import androidx.core.graphics.drawable.IconCompat

private const val ADAPTIVE_ICON_DP = 108
private const val GLYPH_DP = 36
private val GROUND = Color.rgb(0x0A, 0x0A, 0x0C)

@get:DrawableRes
private val ShortcutIcon.glyph: Int
  get() = when (this) {
    ShortcutIcon.PLAY -> R.drawable.icon_shortcut_play
    ShortcutIcon.SEARCH -> R.drawable.icon_shortcut_search
    ShortcutIcon.BOOKMARK -> R.drawable.icon_shortcut_bookmark
    ShortcutIcon.DOWNLOAD -> R.drawable.icon_shortcut_download
  }

/** The glyph on KROMA's ground, for the launcher to cut to its own shape. */
internal fun ShortcutIcon.draw(context: Context): IconCompat {
  val density = context.resources.displayMetrics.density
  val size = (ADAPTIVE_ICON_DP * density).toInt()
  val start = ((ADAPTIVE_ICON_DP - GLYPH_DP) / 2 * density).toInt()
  val end = size - start
  val bitmap = createBitmap(size, size)
  val canvas = Canvas(bitmap).apply { drawColor(GROUND) }
  ContextCompat.getDrawable(context, glyph)?.run {
    setBounds(start, start, end, end)
    draw(canvas)
  }
  return IconCompat.createWithAdaptiveBitmap(bitmap)
}
