package expo.modules.pushseal

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File

private val vectors = JSONObject(File("../../../../../packages/seal/vectors.json").readText())
private val sealed = vectors.getString("sealed")

private fun keys(vararg ids: String): String =
  JSONArray(ids.map { JSONObject(mapOf("id" to it, "key" to vectors.getJSONObject("key").getString("key"))) })
    .toString()

private val kept = keys("other", vectors.getJSONObject("key").getString("id"))

class OpenSealedTest {
  @Test
  fun `the key it names opens it`() {
    val opened = openSealed(sealed, kept)

    assertEquals(JSONObject(vectors.getString("json")).toString(), opened.toString())
  }

  @Test
  fun `no key it names leaves it closed`() {
    assertNull(openSealed(sealed, keys("other")))
  }

  @Test
  fun `one byte changed leaves it closed`() {
    val last = if (sealed.last() == 'Y') 'Z' else 'Y'

    assertNull(openSealed(sealed.dropLast(3) + last + sealed.takeLast(2), kept))
  }

  @Test
  fun `another version leaves it closed`() {
    assertNull(openSealed(sealed.replaceFirst("v1", "v2"), kept))
  }

  @Test
  fun `text that is not a list of keys leaves it closed`() {
    assertNull(openSealed(sealed, "{}"))
  }
}
