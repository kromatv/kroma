package expo.modules.kromawidgets

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceModifier
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxHeight
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.width

internal class Flow(private val axis: Axis, private val weight: GlanceModifier, align: Align?) {
  private val stretches = align == Align.STRETCH

  val room: GlanceModifier
    get() = weight

  fun along(size: Dp): GlanceModifier =
    if (axis == Axis.COLUMN) GlanceModifier.height(size) else GlanceModifier.width(size)

  fun lead(gap: Dp): GlanceModifier =
    if (axis == Axis.COLUMN) GlanceModifier.padding(top = gap) else GlanceModifier.padding(start = gap)

  fun place(child: ResolvedNode): GlanceModifier {
    val main = if (grows(child)) weight else GlanceModifier
    return if (fillsAcross(child)) main.then(across()) else main
  }

  private fun across(): GlanceModifier =
    if (axis == Axis.COLUMN) GlanceModifier.fillMaxWidth() else GlanceModifier.fillMaxHeight()

  private fun grows(child: ResolvedNode): Boolean =
    when (child) {
      is ResolvedStack -> child.look.grow
      is ResolvedImage -> child.look.grow || !fixesMain(child.look, axis)
      is ResolvedProgress -> axis == Axis.ROW
      is ResolvedLink -> grows(child.child)
      is SpacerNode -> child.size == null
      else -> false
    }

  private fun fillsAcross(child: ResolvedNode): Boolean =
    when (child) {
      is ResolvedImage -> !fixesCross(child.look, axis)
      is ResolvedProgress -> axis == Axis.COLUMN
      is ResolvedLink -> fillsAcross(child.child)
      is SpacerNode, is MarkNode -> false
      else -> stretches
    }
}

@Composable
internal fun WidgetStack(stack: ResolvedStack, modifier: GlanceModifier) {
  val theme = LocalWidgetTheme.current
  val look = stack.look
  val filled = theme.color(look.fill)?.let { modifier.background(it) } ?: modifier
  val frame = filled.cornerRadius(theme.radius(look.radius)).padding(theme.space(look.padding))
  when (stack.axis) {
    Axis.LAYER -> Box(frame) { stack.children.forEach { NodeView(it, GlanceModifier.fillMaxSize()) } }
    Axis.COLUMN ->
      Column(frame, verticalAlignment = columnJustify(look.justify), horizontalAlignment = columnAlign(look.align)) {
        FlowChildren(stack, Flow(Axis.COLUMN, GlanceModifier.defaultWeight(), look.align))
      }
    Axis.ROW ->
      Row(frame, horizontalAlignment = rowJustify(look.justify), verticalAlignment = rowAlign(look.align)) {
        FlowChildren(stack, Flow(Axis.ROW, GlanceModifier.defaultWeight(), look.align))
      }
  }
}

@Composable
private fun FlowChildren(stack: ResolvedStack, flow: Flow) {
  val gap = LocalWidgetTheme.current.space(stack.look.gap)
  stack.children.forEachIndexed { index, child ->
    if (index > 0 && stack.look.justify == Justify.BETWEEN) {
      Spacer(flow.room)
    }
    if (child is SpacerNode && child.size != null) {
      Spacer(flow.along(LocalWidgetTheme.current.space(child.size)))
    } else if (index > 0 && gap > 0.dp) {
      Box(flow.place(child).then(flow.lead(gap))) { NodeView(child, GlanceModifier.fillMaxSize()) }
    } else {
      NodeView(child, flow.place(child))
    }
  }
}

private fun columnJustify(justify: Justify?): Alignment.Vertical =
  when (justify) {
    Justify.CENTER -> Alignment.Vertical.CenterVertically
    Justify.END -> Alignment.Vertical.Bottom
    else -> Alignment.Vertical.Top
  }

private fun rowJustify(justify: Justify?): Alignment.Horizontal =
  when (justify) {
    Justify.CENTER -> Alignment.Horizontal.CenterHorizontally
    Justify.END -> Alignment.Horizontal.End
    else -> Alignment.Horizontal.Start
  }

private fun columnAlign(align: Align?): Alignment.Horizontal =
  when (align) {
    Align.CENTER -> Alignment.Horizontal.CenterHorizontally
    Align.END -> Alignment.Horizontal.End
    else -> Alignment.Horizontal.Start
  }

private fun rowAlign(align: Align?): Alignment.Vertical =
  when (align) {
    Align.CENTER -> Alignment.Vertical.CenterVertically
    Align.END -> Alignment.Vertical.Bottom
    else -> Alignment.Vertical.Top
  }
