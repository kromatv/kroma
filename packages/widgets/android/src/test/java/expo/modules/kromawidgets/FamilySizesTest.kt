package expo.modules.kromawidgets

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FamilySizesTest {
  private val all = setOf(Family.SMALL, Family.MEDIUM, Family.LARGE)

  @Test
  fun `picks the largest family the size holds`() {
    assertEquals(Family.SMALL, familyFor(130f, 117f, all))
    assertEquals(Family.MEDIUM, familyFor(276f, 117f, all))
    assertEquals(Family.LARGE, familyFor(276f, 249f, all))
  }

  @Test
  fun `falls back to a smaller family the widget offers`() {
    assertEquals(Family.SMALL, familyFor(276f, 249f, setOf(Family.SMALL, Family.CIRCULAR)))
  }

  @Test
  fun `falls back to the smallest family offered when none fits`() {
    assertEquals(Family.MEDIUM, familyFor(130f, 117f, setOf(Family.MEDIUM, Family.LARGE)))
  }

  @Test
  fun `offers nothing for a widget with no Android family`() {
    assertNull(familyFor(276f, 249f, setOf(Family.INLINE)))
  }
}
