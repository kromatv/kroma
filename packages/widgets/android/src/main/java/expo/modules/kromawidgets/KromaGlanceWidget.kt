package expo.modules.kromawidgets

import android.content.Context
import android.util.Log
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceId
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.provideContent
import androidx.glance.currentState

private const val TEMPLATES_ASSET = "widget-templates.json"
private const val TAG = "KromaWidgets"

private object WidgetTemplates {
  @Volatile private var bundle: TemplateBundle? = null

  fun load(context: Context): TemplateBundle? = bundle ?: read(context)?.also { bundle = it }

  private fun read(context: Context): TemplateBundle? =
    runCatching { context.assets.open(TEMPLATES_ASSET).bufferedReader().use { decodeBundle(it.readText()) } }
      .onFailure { Log.w(TAG, "$TEMPLATES_ASSET cannot be read", it) }
      .getOrNull()
}

/** Draws one widget kind from the app's `widget-templates.json` asset and the data `publish` last
 * wrote for it, at the small, medium or large family the placed size fits. */
class KromaGlanceWidget(private val kind: String) : GlanceAppWidget() {
  override val sizeMode: SizeMode =
    SizeMode.Responsive(ANDROID_FAMILIES.values.map { DpSize(it.widthDp.dp, it.heightDp.dp) }.toSet())

  override suspend fun provideGlance(context: Context, id: GlanceId) {
    val bundle = WidgetTemplates.load(context)
    val files = WidgetFiles(context.filesDir)
    val density = context.resources.displayMetrics.density
    provideContent {
      val revision = currentState(WIDGET_REVISION)
      val data = remember(revision) { files.read(kind) }
      val images = remember(revision) { WidgetImages(files, density) }
      CompositionLocalProvider(LocalWidgetImages provides images) { WidgetScreen(bundle, kind, data) }
    }
  }
}
