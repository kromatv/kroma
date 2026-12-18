package expo.modules.kromawidgets

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceModifier
import androidx.glance.appwidget.testing.unit.isLinearProgressIndicator
import androidx.glance.appwidget.testing.unit.runGlanceAppWidgetUnitTest
import androidx.glance.testing.unit.hasText
import org.json.JSONObject
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class NodeViewTest {
  @get:Rule val folder = TemporaryFolder()

  private val tokens = decodeBundle(File("../conformance/bundle.json").readText()).tokens

  private val template =
    decodeFamily(
      JSONObject(
        """
        {"content": {"type": "stack", "axis": "column", "gap": "sm", "children": [
          {"type": "text", "role": "heading", "value": {"bind": "label"}},
          {"type": "when", "test": "items", "child": {"type": "each", "of": "items", "limit": 2, "child":
            {"type": "stack", "axis": "row", "children": [
              {"type": "image", "fit": "cover", "source": {"bind": "art"}, "width": 40, "aspect": 0.66},
              {"type": "text", "role": "title", "value": {"bind": "title"}},
              {"type": "progress", "value": {"bind": "progress"}}
            ]}}},
          {"type": "spacer"}
        ]}}
        """,
      ),
    )

  private val data =
    mapOf(
      "label" to "Keep watching",
      "items" to listOf(
        mapOf("title" to "Dune", "progress" to 0.5, "art" to "missing.jpg"),
        mapOf("title" to "Alien", "progress" to 0.25),
        mapOf("title" to "Heat", "progress" to 1.0),
      ),
    )

  @Test
  fun `draws each item's title and progress under an uppercase heading`() =
    runGlanceAppWidgetUnitTest {
      setAppWidgetSize(DpSize(276.dp, 117.dp))
      val content = resolveFamily(template, data).content

      provideComposable {
        CompositionLocalProvider(
          LocalWidgetTheme provides WidgetTheme(tokens),
          LocalWidgetImages provides WidgetImages(WidgetFiles(folder.root), 1f),
        ) {
          NodeView(content, GlanceModifier)
        }
      }

      onNode(hasText("KEEP WATCHING")).assertExists()
      onNode(hasText("Dune")).assertExists()
      onNode(hasText("Alien")).assertExists()
      onAllNodes(hasText("Heat")).assertCountEquals(0)
      onNode(isLinearProgressIndicator(0.25f)).assertExists()
    }
}
