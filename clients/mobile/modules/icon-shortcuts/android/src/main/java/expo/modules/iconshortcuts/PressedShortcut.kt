package expo.modules.iconshortcuts

import java.util.concurrent.atomic.AtomicReference

/**
 * The target of the last shortcut pressed, kept until JavaScript takes it: the press that
 * launches the app arrives before any JavaScript runs.
 */
internal object PressedShortcut {
  private val target = AtomicReference<String?>()
  private val listener = AtomicReference<(() -> Unit)?>()

  fun listen(onPress: (() -> Unit)?) = listener.set(onPress)

  fun press(pressed: String) {
    target.set(pressed)
    listener.get()?.invoke()
  }

  fun take(): String? = target.getAndSet(null)
}
