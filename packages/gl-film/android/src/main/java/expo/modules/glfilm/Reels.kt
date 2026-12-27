package expo.modules.glfilm

/** The film's own code, which draws on the thread of the OpenGL ES context it was opened on. */
internal object Reels {
  init {
    System.loadLibrary("gl-film")
  }

  external fun keep(bytes: ByteArray): Int

  external fun drop(film: Int)

  /** For how many starts of the app in a row a film was not taken down as it should, as [file] holds it. */
  external fun lostStarts(file: String): Int

  external fun setLostStarts(file: String, lost: Int)

  external fun open(film: Int): Long

  external fun fit(reel: Long, size: IntArray): Boolean

  /** Whether that was the last frame. */
  external fun draw(reel: Long, seconds: Double, freed: Double, wide: Int, tall: Int): Boolean

  external fun close(reel: Long)
}
