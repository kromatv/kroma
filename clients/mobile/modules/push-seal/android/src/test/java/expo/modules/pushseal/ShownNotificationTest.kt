package expo.modules.pushseal

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

private const val UNOPENED = "New notification"

private fun banner(title: String, vararg rest: Pair<String, String>): Map<String, String> =
  mapOf("gcm.n.e" to "1", "gcm.n.title" to title) + rest

class ShownNotificationTest {
  @Test
  fun `the words and the picture go where Android draws them from`() {
    val fields = shownFields(
      JSONObject("""{"title":"Dune","body":"Ready to watch","imageUrl":"https://img/p.jpg"}"""),
      UNOPENED,
    )

    val expected =
      banner("Dune", "gcm.n.body" to "Ready to watch", "gcm.n.image" to "https://img/p.jpg")
    assertEquals(expected, fields)
  }

  @Test
  fun `what a tap needs travels as text`() {
    val fields = shownFields(
      JSONObject(
        """{"title":"Dune","subject":{"kind":"movie"},"link":"/movie/ab12",
          |"category":"request_review","actions":[{"id":"approve"}]}
        """.trimMargin(),
      ),
      UNOPENED,
    )

    assertEquals("""{"kind":"movie"}""", fields["subject"])
    assertEquals("/movie/ab12", fields["link"])
    assertEquals("""[{"id":"approve"}]""", fields["actions"])
    assertEquals("request_review", fields["category"])
    assertEquals("request_review", fields["categoryId"])
  }

  @Test
  fun `one that could not be opened says who sent it and that something is new`() {
    val fields = shownFields(null, UNOPENED)

    assertEquals(banner("KROMA", "gcm.n.body" to UNOPENED), fields)
  }

  @Test
  fun `a notification with a title alone stays without a body`() {
    val fields = shownFields(JSONObject("""{"title":"Dune"}"""), UNOPENED)

    assertEquals(banner("Dune"), fields)
  }
}
