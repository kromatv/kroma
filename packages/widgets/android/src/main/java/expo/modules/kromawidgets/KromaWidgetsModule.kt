package expo.modules.kromawidgets

import android.content.Context
import android.util.Log
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import kotlinx.coroutines.runBlocking

private const val TAG = "KromaWidgets"

class ImageRequest : Record {
  @Field var url: String = ""

  @Field var file: String = ""

  @Field var headers: Map<String, String> = emptyMap()
}

/** What the app hands its widgets: `publish` stores one kind's data and the images it names, then
 * redraws that kind; `clear` removes every data file and image, and redraws every widget. */
class KromaWidgetsModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("KromaWidgets")

    AsyncFunction("publish") { kind: String, json: String, images: List<ImageRequest> ->
      val app = context
      val requests = images.map { RemoteImage(it.url, it.file, it.headers) }
      val failed = WidgetPublisher(WidgetFiles(app.filesDir)).publish(kind, json, requests)
      failed.forEach { Log.w(TAG, "${it.url} could not be downloaded as ${it.file}") }
      runBlocking { redrawWidgets(app) { it == kind } }
    }

    AsyncFunction("clear") {
      val app = context
      WidgetPublisher(WidgetFiles(app.filesDir)).clear()
      runBlocking { redrawWidgets(app) { true } }
    }
  }
}
