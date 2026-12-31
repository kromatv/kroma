package expo.modules.appicon

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** After an update, sees to it that the launcher still shows the app. */
class AppUpdatedReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) {
      LauncherIcons(context).keepOneShown()
    }
  }
}
