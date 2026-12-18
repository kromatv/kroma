package expo.modules.kromawidgets

import android.os.Build
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Color
import androidx.glance.GlanceModifier
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.action.clickable
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.appWidgetBackground
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.fillMaxSize

private const val EMPTY_MARK_DP = 40.0

private fun widgetFrame(): GlanceModifier {
  val frame = GlanceModifier.fillMaxSize().appWidgetBackground()
  return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
    frame.cornerRadius(android.R.dimen.system_app_widget_background_radius)
  } else {
    frame
  }
}

@Composable
internal fun WidgetScreen(bundle: TemplateBundle?, kind: String, data: WidgetData?) {
  val size = LocalSize.current
  val template = bundle?.widgets?.firstOrNull { it.kind == kind }
  val chosen = template?.let { familyFor(size.width.value, size.height.value, it.families.keys) }
  val family = chosen?.let { template.families[it] }
  val theme = remember(bundle) { bundle?.let { WidgetTheme(it.tokens) } }
  if (theme == null || family == null || data == null || data.kind != kind) {
    EmptyWidget(theme)
  } else {
    CompositionLocalProvider(LocalWidgetTheme provides theme) { FamilyRoot(resolveFamily(family, data.data)) }
  }
}

@Composable
private fun FamilyRoot(family: ResolvedFamily) {
  val context = LocalContext.current
  val frame = LocalWidgetTheme.current.color(family.background)?.let { widgetFrame().background(it) } ?: widgetFrame()
  val root = family.href?.let { frame.clickable(openUri(context, it)) } ?: frame
  Box(root) { NodeView(family.content, GlanceModifier.fillMaxSize()) }
}

@Composable
private fun EmptyWidget(theme: WidgetTheme?) {
  val context = LocalContext.current
  val frame = widgetFrame().background(theme?.background ?: Color.Black)
  val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
  Box(launch?.let { frame.clickable(actionStartActivity(it)) } ?: frame, contentAlignment = Alignment.Center) {
    WidgetMark(EMPTY_MARK_DP, GlanceModifier)
  }
}
