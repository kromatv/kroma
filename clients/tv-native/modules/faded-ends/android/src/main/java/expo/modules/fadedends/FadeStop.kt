package expo.modules.fadedends

import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/** `left` is how much of the fade is left, `y` density-independent pixels in from the edge. */
class FadeStop : Record {
  @Field val y: Float = 0f

  @Field val left: Float = 0f
}
