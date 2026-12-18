package expo.modules.kromawidgets

import com.sun.net.httpserver.HttpServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.net.InetSocketAddress

private const val KEPT = "kept.jpg"
private const val NEW = "new.jpg"
private const val OTHER = "other.jpg"
private const val ART = "art.jpg"
private const val FIRST_URL = "http://a/1"

class WidgetPublisherTest {
  @get:Rule val folder = TemporaryFolder()

  private val images by lazy { File(folder.root, "widgets/images").apply { mkdirs() } }
  private val downloaded = mutableListOf<String>()

  private fun publisher() =
    WidgetPublisher(WidgetFiles(folder.root)) { image, target ->
      downloaded += image.file
      target.writeText(image.url)
    }

  private fun data(kind: String, vararg files: String): String {
    val items = files.joinToString(",") { "{\"art\":\"$it\"}" }
    return """{"version":1,"kind":"$kind","updatedAt":"2026-12-18T10:00:00Z","data":{"items":[$items]}}"""
  }

  @Test
  fun `downloads only the images not already on disk and writes the data`() {
    File(images, KEPT).writeText("old")
    val wanted = listOf(RemoteImage(FIRST_URL, KEPT), RemoteImage("http://a/2", NEW))

    publisher().publish("continue", data("continue", KEPT, NEW), wanted)

    assertEquals(listOf(NEW), downloaded)
    assertEquals("old", File(images, KEPT).readText())
    assertEquals("continue", WidgetFiles(folder.root).read("continue")?.kind)
  }

  @Test
  fun `removes the images no data file names any more`() {
    File(images, "gone.jpg").writeText("x")
    File(images, OTHER).writeText("x")
    publisher().publish("next", data("next", OTHER), emptyList())

    publisher().publish("continue", data("continue"), emptyList())

    assertFalse(File(images, "gone.jpg").exists())
    assertTrue(File(images, OTHER).exists())
  }

  @Test
  fun `keeps going when a download fails and reports it`() {
    val failing = WidgetPublisher(WidgetFiles(folder.root)) { _, _ -> error("offline") }

    val failed = failing.publish("continue", data("continue", "a.jpg"), listOf(RemoteImage(FIRST_URL, "a.jpg")))

    assertEquals(listOf("a.jpg"), failed.map { it.file })
    assertEquals("continue", WidgetFiles(folder.root).read("continue")?.kind)
  }

  @Test
  fun `refuses a file name that leaves the images folder`() {
    assertThrows(IllegalArgumentException::class.java) {
      publisher().publish("continue", data("continue"), listOf(RemoteImage(FIRST_URL, "../data/continue.json")))
    }
  }

  @Test
  fun `refuses data written for another kind`() {
    assertThrows(IllegalArgumentException::class.java) { publisher().publish("continue", data("next"), emptyList()) }
  }

  @Test
  fun `clear removes every data file and image`() {
    publisher().publish("continue", data("continue", "a.jpg"), listOf(RemoteImage(FIRST_URL, "a.jpg")))

    publisher().clear()

    assertEquals(null, WidgetFiles(folder.root).read("continue"))
    assertEquals(0, images.listFiles().orEmpty().size)
  }

  @Test
  fun `downloads over http with the headers asked for`() {
    val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    server.createContext("/art") { exchange ->
      val body = (exchange.requestHeaders.getFirst("Authorization") ?: "none").toByteArray()
      exchange.sendResponseHeaders(200, body.size.toLong())
      exchange.responseBody.use { it.write(body) }
    }
    server.start()
    val target = File(images, ART)

    try {
      val url = "http://127.0.0.1:${server.address.port}/art"
      downloadImage(RemoteImage(url, ART, mapOf("Authorization" to "Bearer t")), target)
    } finally {
      server.stop(0)
    }

    assertEquals("Bearer t", target.readText())
    assertEquals(listOf(ART), images.list().orEmpty().toList())
  }
}
