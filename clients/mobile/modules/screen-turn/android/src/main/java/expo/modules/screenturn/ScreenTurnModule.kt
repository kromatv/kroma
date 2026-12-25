package expo.modules.screenturn

import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Whether the screen follows the phone as it turns: Android's auto-rotate
 * setting, which any app may read.
 */
class ScreenTurnModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ScreenTurn")

    Function("side") {
      if (autoRotates()) "any" else null
    }
  }

  private fun autoRotates(): Boolean {
    val resolver = appContext.reactContext?.contentResolver ?: return true
    return Settings.System.getInt(resolver, Settings.System.ACCELEROMETER_ROTATION, 1) == 1
  }
}
