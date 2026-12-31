package expo.modules.appicon

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AppIconModule : Module() {
  private val launcher: LauncherIcons
    get() = LauncherIcons(appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost())

  override fun definition() = ModuleDefinition {
    Name("AppIcon")

    Constant("canChange") { launcher.icons.size > 1 }

    Constant("canShowLate") { launcher.canShowLate }

    AsyncFunction("read") { launcher.shown()?.name }

    AsyncFunction("show") { icon: String? -> launcher.show(icon, appContext.currentActivity) }
  }
}
