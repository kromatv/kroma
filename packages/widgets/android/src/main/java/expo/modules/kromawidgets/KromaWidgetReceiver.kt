package expo.modules.kromawidgets

import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver

/** The broadcast receiver of one widget kind. The app declares one subclass per kind, such as
 * `class ContinueWidgetReceiver : KromaWidgetReceiver("continue")`, and lists it in its manifest. */
abstract class KromaWidgetReceiver(val kind: String) : GlanceAppWidgetReceiver() {
  override val glanceAppWidget: GlanceAppWidget = KromaGlanceWidget(kind)
}
