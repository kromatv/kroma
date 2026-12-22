package expo.modules.pushseal

import android.content.Context
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.typedarray.Uint8Array
import java.security.SecureRandom

/** Keeps the keys a sealed notification is opened with where [SealedMessagingService], which runs
 * while the app is closed, reads them. */
class PushSealModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PushSeal")

    Function("fillRandom") { bytes: Uint8Array ->
      val drawn = ByteArray(bytes.byteLength).also(SecureRandom()::nextBytes)
      bytes.write(drawn, 0, drawn.size)
    }

    AsyncFunction("read") { readKeys(context) }

    AsyncFunction("write") { text: String -> writeKeys(context, text) }
  }
}
