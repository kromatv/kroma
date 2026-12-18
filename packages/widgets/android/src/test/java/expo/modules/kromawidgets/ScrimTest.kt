package expo.modules.kromawidgets

import org.junit.Assert.assertEquals
import org.junit.Test

class ScrimTest {
  private val stops = listOf(ScrimStop(0.0, 0.94), ScrimStop(0.3, 0.86), ScrimStop(0.92, 0.0))

  @Test
  fun `takes each stop's alpha at the stop`() {
    assertEquals(0.94, scrimAlpha(stops, 0.0), 1e-9)
    assertEquals(0.86, scrimAlpha(stops, 0.3), 1e-9)
  }

  @Test
  fun `blends linearly between two stops`() {
    assertEquals(0.90, scrimAlpha(stops, 0.15), 1e-9)
  }

  @Test
  fun `is clear above the last stop`() {
    assertEquals(0.0, scrimAlpha(stops, 1.0), 1e-9)
  }
}
