package expo.modules.iconshortcuts

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle

private const val TARGET = "target"

/**
 * What a shortcut opens: it draws nothing, keeps the press and opens the app as its icon does.
 * The system starts the main activity again from the intent that first launched it, which must
 * then never be a press.
 */
class ShortcutPressActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    intent.getStringExtra(TARGET)?.let(PressedShortcut::press)
    packageManager.getLaunchIntentForPackage(packageName)?.let(::startActivity)
    finish()
  }

  internal companion object {
    fun intent(context: Context, target: String): Intent =
      Intent(context, ShortcutPressActivity::class.java)
        .setAction(Intent.ACTION_VIEW)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        .putExtra(TARGET, target)
  }
}
