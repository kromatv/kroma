package expo.modules.kromawidgets

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized
import java.io.File

@RunWith(Parameterized::class)
class ResolverConformanceTest(private val name: String, private val case: JSONObject) {
  companion object {
    @JvmStatic
    @Parameterized.Parameters(name = "{0}")
    fun cases(): List<Array<Any>> {
      val cases = JSONArray(File("../conformance/resolve.json").readText())
      return (0 until cases.length()).map { cases.getJSONObject(it) }.map { arrayOf(it.getString("name"), it) }
    }
  }

  @Test
  fun `resolves the case as the reference resolver does`() {
    val template = decodeFamily(case.getJSONObject("template"))

    val resolved = resolveFamily(template, plain(case.get("data")))

    assertEquals(name, plain(case.getJSONObject("expected")), familyJson(resolved))
  }
}
