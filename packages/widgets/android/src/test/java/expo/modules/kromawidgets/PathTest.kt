package expo.modules.kromawidgets

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PathTest {
  @Test
  fun `prints numbers as JavaScript does`() {
    val printed = listOf(12.0, 1.5, -0.25, 0.000001, 1e-7, 1e20, 1e21, 123456789.125).map(::jsNumber)

    assertEquals(listOf("12", "1.5", "-0.25", "0.000001", "1e-7", "100000000000000000000", "1e+21", "123456789.125"), printed)
  }

  @Test
  fun `an item that is null is still the item inside each`() {
    val scope = Scope(mapOf("title" to "root"), Item(null))

    assertEquals(null, read("title", scope))
    assertEquals("root", read("/title", scope))
  }

  @Test
  fun `an index past the end of a list reads nothing`() {
    assertEquals(null, read("items.5", Scope(mapOf("items" to listOf("a")))))
  }

  @Test
  fun `truthy follows the when rule`() {
    assertTrue(truthy(mapOf<String, Any?>()))
    assertFalse(truthy(Double.NaN))
    assertFalse(truthy(""))
    assertFalse(truthy(emptyList<Any?>()))
  }
}
