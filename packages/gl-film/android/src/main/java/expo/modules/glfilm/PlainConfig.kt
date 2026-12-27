package expo.modules.glfilm

import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLDisplay

/** A picture that may show what is behind it, as deep as the device has it. */
internal fun plainConfig(display: EGLDisplay): EGLConfig =
  find(display, 8) ?: find(display, 0) ?: error("This device has no OpenGL ES 2")

private fun find(display: EGLDisplay, depth: Int): EGLConfig? {
  val asks = intArrayOf(
    EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT,
    EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT or EGL14.EGL_PBUFFER_BIT,
    EGL14.EGL_RED_SIZE, depth,
    EGL14.EGL_GREEN_SIZE, depth,
    EGL14.EGL_BLUE_SIZE, depth,
    EGL14.EGL_ALPHA_SIZE, depth,
    EGL14.EGL_NONE,
  )
  val found = arrayOfNulls<EGLConfig>(1)
  val count = IntArray(1)
  EGL14.eglChooseConfig(display, asks, 0, found, 0, 1, count, 0)
  return found[0]
}
