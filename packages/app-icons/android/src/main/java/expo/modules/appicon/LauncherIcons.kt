package expo.modules.appicon

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DEFAULT
import android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DISABLED
import android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_ENABLED
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.os.Build
import androidx.annotation.RequiresApi

/**
 * One of the app's icons: a launcher entry of its manifest. The one the app is installed with has
 * no name.
 */
internal data class LauncherIcon(val name: String?, val component: ComponentName, val atInstall: Boolean)

/** The launcher entries the Expo plugin wrote, of which one at a time is on. */
internal class LauncherIcons(private val context: Context) {
  private val packages = context.packageManager

  val icons: List<LauncherIcon> = packages
    .getPackageInfo(context.packageName, EVERY_ENTRY)
    .activities
    .orEmpty()
    .mapNotNull(::iconOf)

  /** Android TV's launcher keeps the banner it has drawn until the app is updated or the TV restarts. */
  val canShowLate: Boolean = packages.hasSystemFeature(PackageManager.FEATURE_LEANBACK)

  fun shown(): LauncherIcon? = icons.firstOrNull(::isOn)

  /** Shows the icon called [name], or the one of the install for null. [open] is the app on screen. */
  fun show(name: String?, open: Activity? = null) {
    val chosen = icons.firstOrNull { it.name == name } ?: throw UnknownIconException(name)
    turn(chosen, true)
    open?.startActivity(openedFrom(chosen))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N_MR1) {
      moveShortcuts(chosen)
    }
    icons.filter { it != chosen && isOn(it) }.forEach { turn(it, false) }
  }

  /** The launcher has no way into an app whose chosen icon left it in an update. */
  fun keepOneShown() {
    if (icons.isNotEmpty() && shown() == null) {
      show(null)
    }
  }

  /**
   * Android closes an app opened from an entry that is turned off. Opened again from the one that is
   * on, the app stays as it is, and Android remembers that entry in place of the first: the activity
   * is a `singleTask` with `relinquishTaskIdentity`.
   */
  private fun openedFrom(icon: LauncherIcon): Intent = Intent(Intent.ACTION_MAIN)
    .addCategory(Intent.CATEGORY_LAUNCHER)
    .setComponent(icon.component)
    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

  /** Android removes the shortcuts of an entry that is turned off. An update keeps all it is not given. */
  @RequiresApi(Build.VERSION_CODES.N_MR1)
  private fun moveShortcuts(icon: LauncherIcon) {
    val shortcuts = context.getSystemService(ShortcutManager::class.java) ?: return
    val ids = (shortcuts.dynamicShortcuts + shortcuts.pinnedShortcuts).map { it.id }.distinct()
    if (ids.isNotEmpty()) {
      shortcuts.updateShortcuts(ids.map { ShortcutInfo.Builder(context, it).setActivity(icon.component).build() })
    }
  }

  private fun iconOf(activity: ActivityInfo): LauncherIcon? {
    val name = activity.metaData?.getString(ICON_KEY) ?: return null
    val atInstall = name == AT_INSTALL
    val component = ComponentName(activity.packageName, activity.name)
    return LauncherIcon(name.takeUnless { atInstall }, component, atInstall)
  }

  private fun isOn(icon: LauncherIcon): Boolean =
    when (val state = packages.getComponentEnabledSetting(icon.component)) {
      COMPONENT_ENABLED_STATE_DEFAULT -> icon.atInstall
      else -> state == COMPONENT_ENABLED_STATE_ENABLED
    }

  private fun turn(icon: LauncherIcon, on: Boolean) {
    val state = when {
      on == icon.atInstall -> COMPONENT_ENABLED_STATE_DEFAULT
      on -> COMPONENT_ENABLED_STATE_ENABLED
      else -> COMPONENT_ENABLED_STATE_DISABLED
    }
    packages.setComponentEnabledSetting(icon.component, state, PackageManager.DONT_KILL_APP)
  }

  private companion object {
    const val ICON_KEY = "tv.kroma.APP_ICON"
    const val AT_INSTALL = "default"

    @Suppress("DEPRECATION")
    const val EVERY_ENTRY = PackageManager.GET_ACTIVITIES or
      PackageManager.GET_META_DATA or
      PackageManager.GET_DISABLED_COMPONENTS
  }
}
