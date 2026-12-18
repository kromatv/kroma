package expo.modules.kromawidgets

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class TemplateDecoderTest {
  private val sample = File("../conformance/bundle.json").readText()

  private fun kinds(node: WidgetNode): List<String> =
    listOf(node::class.java.simpleName) +
      when (node) {
        is StackNode -> node.children.flatMap(::kinds)
        is LinkNode -> kinds(node.child)
        is EachNode -> kinds(node.child)
        is WhenNode -> kinds(node.child) + (node.otherwise?.let(::kinds) ?: emptyList())
        else -> emptyList()
      }

  @Test
  fun `decodes a bundle the TypeScript compiler wrote`() {
    val bundle = decodeBundle(sample)

    val widget = bundle.widgets.single()
    assertEquals("continue", widget.kind)
    assertEquals(setOf(Family.SMALL, Family.MEDIUM, Family.RECTANGULAR, Family.CIRCULAR, Family.INLINE), widget.families.keys)
    assertEquals("Reprendre", widget.gallery.name["fr"])
    assertEquals(16.0, bundle.tokens.space[Space.MD])
    assertEquals(TypeStyle(11.0, 700, 16.0, 0.66, true), bundle.tokens.type[TextRole.HEADING])
    assertEquals(ScrimStop(0.0, 0.94), bundle.tokens.scrim.first())
  }

  @Test
  fun `decodes every node type the sample uses with its fields`() {
    val bundle = decodeBundle(sample)

    val small = bundle.widgets.single().families.getValue(Family.SMALL)
    val medium = bundle.widgets.single().families.getValue(Family.MEDIUM)
    val layer = small.content as StackNode
    assertEquals(Bound("first.href"), small.href)
    assertEquals(Axis.LAYER, layer.axis)
    assertEquals(ImageNode(Bound("first.backdrop"), ImageLook(Fit.COVER, scrim = true)), layer.children[0])
    assertEquals(
      setOf("StackNode", "TextNode", "ImageNode", "ProgressNode", "SpacerNode", "MarkNode", "LinkNode", "EachNode", "WhenNode"),
      (kinds(small.content) + kinds(medium.content)).toSet(),
    )
  }

  @Test
  fun `every colour the tokens carry parses`() {
    val bundle = decodeBundle(sample)

    val unparsed = bundle.tokens.colors.filterValues { parseColor(it) == null }
    assertTrue(unparsed.toString(), unparsed.isEmpty())
  }

  @Test
  fun `refuses a bundle of a version it does not know`() {
    val future = sample.replaceFirst("\"version\": 1", "\"version\": 2")

    assertThrows(TemplateError::class.java) { decodeBundle(future) }
  }

  @Test
  fun `refuses a node type it does not know`() {
    val unknown = sample.replaceFirst("\"type\": \"mark\"", "\"type\": \"marquee\"")

    assertThrows(TemplateError::class.java) { decodeBundle(unknown) }
  }

  @Test
  fun `decodes a data file with its values as plain Kotlin values`() {
    val json = """{"version":1,"kind":"continue","updatedAt":"2026-12-18T10:00:00.000Z","data":{"n":3,"items":[{"t":"A"}],"none":null}}"""

    val data = decodeWidgetData(json)

    assertEquals(mapOf("n" to 3.0, "items" to listOf(mapOf("t" to "A")), "none" to null), data.data)
  }

  @Test
  fun `refuses a data file whose date has no offset`() {
    val json = """{"version":1,"kind":"continue","updatedAt":"2026-12-18T10:00:00","data":{}}"""

    assertThrows(TemplateError::class.java) { decodeWidgetData(json) }
  }
}
