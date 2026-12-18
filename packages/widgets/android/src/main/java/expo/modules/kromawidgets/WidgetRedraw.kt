package expo.modules.kromawidgets

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.state.updateAppWidgetState

internal val WIDGET_REVISION = longPreferencesKey("kroma.widgets.revision")

private fun receiverOf(context: Context, component: ComponentName): KromaWidgetReceiver? =
  runCatching { context.classLoader.loadClass(component.className).getDeclaredConstructor().newInstance() }
    .getOrNull() as? KromaWidgetReceiver

internal suspend fun redrawWidgets(context: Context, drawn: (String) -> Boolean) {
  val system = AppWidgetManager.getInstance(context)
  val glance = GlanceAppWidgetManager(context)
  val providers = system.installedProviders.map { it.provider }.filter { it.packageName == context.packageName }
  for (component in providers) {
    val receiver = receiverOf(context, component)?.takeIf { drawn(it.kind) } ?: continue
    for (appWidgetId in system.getAppWidgetIds(component)) {
      val id = glance.getGlanceIdBy(appWidgetId)
      updateAppWidgetState(context, id) { it[WIDGET_REVISION] = (it[WIDGET_REVISION] ?: 0L) + 1 }
      receiver.glanceAppWidget.update(context, id)
    }
  }
}
