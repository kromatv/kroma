package expo.modules.kromawidgets

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalSize
import androidx.glance.appwidget.cornerRadius
import androidx.glance.layout.Box
import androidx.glance.layout.ContentScale
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.height
import androidx.glance.layout.width

internal fun fixesMain(look: ImageLook, axis: Axis): Boolean =
  if (axis == Axis.COLUMN) look.width != null && look.aspect != null else look.width != null

internal fun fixesCross(look: ImageLook, axis: Axis): Boolean =
  if (axis == Axis.COLUMN) look.width != null else look.width != null && look.aspect != null

private fun fixedSize(look: ImageLook): GlanceModifier {
  val width = look.width ?: return GlanceModifier
  val sized = GlanceModifier.width(width.toFloat().dp)
  return look.aspect?.let { sized.height((width / it).toFloat().dp) } ?: sized
}

private fun scaleOf(look: ImageLook): ContentScale =
  when {
    look.aspect != null && look.width == null -> ContentScale.Fit
    look.fit == Fit.COVER -> ContentScale.Crop
    else -> ContentScale.Fit
  }

@Composable
internal fun WidgetImage(image: ResolvedImage, modifier: GlanceModifier) {
  val theme = LocalWidgetTheme.current
  val images = LocalWidgetImages.current
  val widget = LocalSize.current
  val look = image.look
  val height = look.width?.let { width -> look.aspect?.let { width / it } }
  val frame = Frame(look.width ?: widget.width.value.toDouble(), height ?: widget.height.value.toDouble())
  val bitmap = remember(images, image.source, frame) { images.load(image.source, frame, look) }
  Box(modifier.then(fixedSize(look)).cornerRadius(theme.radius(look.radius))) {
    if (bitmap != null) {
      Image(ImageProvider(bitmap), null, GlanceModifier.fillMaxSize(), scaleOf(look))
    }
    if (look.scrim) {
      Image(ImageProvider(theme.scrim), null, GlanceModifier.fillMaxSize(), ContentScale.FillBounds)
    }
  }
}
