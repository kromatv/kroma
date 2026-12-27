package expo.modules.glfilm

import android.app.Activity
import android.os.Build
import android.view.ViewGroup
import android.window.SplashScreenView
import androidx.core.view.children
import kotlinx.coroutines.android.awaitFrame
import kotlinx.coroutines.withTimeoutOrNull

/** After this long Android takes the launch screen away by itself. */
private const val GIVE_UP_MS = 2_000L

/** Comes back once Android has put the launch screen into the window of the app, and has been told that it is there. */
internal suspend fun Activity.takesLaunchScreen() {
  val views = (window.decorView as? ViewGroup)?.children
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || views == null) {
    return
  }
  withTimeoutOrNull(GIVE_UP_MS) {
    while (views.none { it is SplashScreenView }) {
      awaitFrame()
    }
    repeat(2) { awaitFrame() }
  }
}
