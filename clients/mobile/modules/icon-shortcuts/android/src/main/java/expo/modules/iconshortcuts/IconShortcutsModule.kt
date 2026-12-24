package expo.modules.iconshortcuts

import android.content.Context
import androidx.core.content.pm.ShortcutManagerCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Sets the lines a long press on the app's icon shows, and hands JavaScript the one pressed. */
class IconShortcutsModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("IconShortcuts")

    Events("onPress")

    OnStartObserving {
      PressedShortcut.listen { sendEvent("onPress") }
    }

    OnStopObserving {
      PressedShortcut.listen(null)
    }

    AsyncFunction("set") { shortcuts: List<IconShortcut> ->
      val shown = shortcuts.take(ShortcutManagerCompat.getMaxShortcutCountPerActivity(context))
      ShortcutManagerCompat.setDynamicShortcuts(context, shown.mapIndexed { rank, it -> it.info(context, rank) })
    }

    Function("takePressed") { PressedShortcut.take() }
  }
}
