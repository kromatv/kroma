package expo.modules.kromawidgets

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.action.Action
import androidx.glance.action.clickable
import androidx.glance.appwidget.LinearProgressIndicator
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.layout.Spacer
import androidx.glance.layout.height
import androidx.glance.layout.size
import androidx.glance.text.Text
import java.util.Locale

private const val MARK_DRAWABLE = "kroma_widget_mark"
private val PROGRESS_HEIGHT = 4.dp

internal fun openUri(context: Context, href: String): Action =
  actionStartActivity(Intent(Intent.ACTION_VIEW, Uri.parse(href)).setPackage(context.packageName))

/** Opens the app by its activity: the launcher entry is another one once the app's icon has changed. */
internal fun openApp(context: Context): Action? {
  val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
  val entry = launch.resolveActivityInfo(context.packageManager, 0) ?: return null
  return actionStartActivity(launch.setClassName(context, entry.targetActivity ?: entry.name))
}

@Composable
internal fun NodeView(node: ResolvedNode, modifier: GlanceModifier) {
  when (node) {
    is ResolvedStack -> WidgetStack(node, modifier)
    is ResolvedText -> WidgetText(node, modifier)
    is ResolvedImage -> WidgetImage(node, modifier)
    is ResolvedProgress -> WidgetProgress(node, modifier)
    is ResolvedLink -> NodeView(node.child, modifier.clickable(openUri(LocalContext.current, node.href)))
    is SpacerNode -> Spacer(modifier)
    is MarkNode -> WidgetMark(node.size, modifier)
  }
}

@Composable
private fun WidgetText(text: ResolvedText, modifier: GlanceModifier) {
  val theme = LocalWidgetTheme.current
  val value = if (theme.type(text.look.role).uppercase) text.value.uppercase(Locale.getDefault()) else text.value
  Text(value, modifier, theme.textStyle(text.look), maxLines = text.look.lines ?: Int.MAX_VALUE)
}

@Composable
private fun WidgetProgress(progress: ResolvedProgress, modifier: GlanceModifier) {
  val theme = LocalWidgetTheme.current
  LinearProgressIndicator(
    progress = progress.value.toFloat(),
    modifier = modifier.height(PROGRESS_HEIGHT),
    color = theme.progressColor(progress.look.color),
    backgroundColor = theme.trackColor(progress.look.track),
  )
}

@Composable
internal fun WidgetMark(size: Double, modifier: GlanceModifier) {
  val context = LocalContext.current
  val drawable = context.resources.getIdentifier(MARK_DRAWABLE, "drawable", context.packageName)
  val resource = drawable.takeIf { it != 0 } ?: context.applicationInfo.icon
  Image(ImageProvider(resource), contentDescription = null, modifier = modifier.size(size.toFloat().dp))
}
