package expo.modules.glfilm

import android.opengl.EGL14
import android.opengl.GLSurfaceView
import javax.microedition.khronos.egl.EGL10
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.egl.EGLDisplay

/** A picture that may show what is behind it, as deep as the device has it. */
internal object PlainConfig : GLSurfaceView.EGLConfigChooser {
  override fun chooseConfig(egl: EGL10, display: EGLDisplay): EGLConfig =
    find(egl, display, 8) ?: find(egl, display, 0) ?: error("This device has no OpenGL ES 2")

  private fun find(egl: EGL10, display: EGLDisplay, depth: Int): EGLConfig? {
    val asks = intArrayOf(
      EGL10.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT,
      EGL10.EGL_RED_SIZE, depth,
      EGL10.EGL_GREEN_SIZE, depth,
      EGL10.EGL_BLUE_SIZE, depth,
      EGL10.EGL_ALPHA_SIZE, depth,
      EGL10.EGL_NONE,
    )
    val found = arrayOfNulls<EGLConfig>(1)
    val count = IntArray(1)
    egl.eglChooseConfig(display, asks, found, 1, count)
    return found[0]
  }
}
