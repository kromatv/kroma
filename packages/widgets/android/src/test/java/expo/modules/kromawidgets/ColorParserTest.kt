package expo.modules.kromawidgets

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ColorParserTest {
  @Test
  fun `reads six hex digits as an opaque colour`() {
    assertEquals(0xFF0A0A0C.toInt(), parseColor("#0A0A0C"))
  }

  @Test
  fun `reads the last two of eight hex digits as alpha`() {
    assertEquals(0x80F4B642.toInt(), parseColor("#f4b64280"))
  }

  @Test
  fun `reads rgba with its alpha between zero and one`() {
    assertEquals(0x9E121216.toInt(), parseColor("rgba(18, 18, 22, 0.62)"))
  }

  @Test
  fun `refuses what is not one of the three forms`() {
    assertNull(parseColor("accent"))
    assertNull(parseColor("#fff"))
    assertNull(parseColor("rgb(1, 2, 3)"))
  }
}
