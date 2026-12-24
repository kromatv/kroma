package expo.modules.iconshortcuts

import android.content.Context
import androidx.core.content.pm.ShortcutInfoCompat
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.types.Enumerable

private const val SEPARATOR = " · "

enum class ShortcutIcon(val value: String) : Enumerable {
  PLAY("play"),
  SEARCH("search"),
  BOOKMARK("bookmark"),
  DOWNLOAD("download"),
}

class IconShortcut : Record {
  @Field var id: String = ""

  @Field var title: String = ""

  @Field var subtitle: String? = null

  @Field var icon: ShortcutIcon = ShortcutIcon.PLAY

  @Field var target: String = ""
}

/** The shortcut as the launcher shows it, the lowest `rank` nearest the icon. */
internal fun IconShortcut.info(context: Context, rank: Int): ShortcutInfoCompat =
  ShortcutInfoCompat.Builder(context, id)
    .setShortLabel(subtitle ?: title)
    .setLongLabel(listOfNotNull(title, subtitle).joinToString(SEPARATOR))
    .setIcon(icon.draw(context))
    .setIntent(ShortcutPressActivity.intent(context, target))
    .setRank(rank)
    .build()
