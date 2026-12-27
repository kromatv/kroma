package expo.modules.glfilm

import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLSurface
import android.view.Surface

private val NOTHING_MORE = intArrayOf(EGL14.EGL_NONE)

/** An OpenGL ES 2 context for the thread that makes it, which can draw before there is a window to draw on. */
internal class Stage {
  private val display: EGLDisplay = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
  private val config: EGLConfig
  private val context: EGLContext
  private val nowhere: EGLSurface
  private var window: EGLSurface = EGL14.EGL_NO_SURFACE

  init {
    val version = IntArray(2)
    check(EGL14.eglInitialize(display, version, 0, version, 1)) { "This device has no EGL" }
    config = plainConfig(display)
    val second = intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE)
    context = EGL14.eglCreateContext(display, config, EGL14.EGL_NO_CONTEXT, second, 0)
    val dot = intArrayOf(EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE)
    nowhere = EGL14.eglCreatePbufferSurface(display, config, dot, 0)
    drawOn(nowhere)
  }

  fun enter(surface: Surface) {
    leave()
    window = EGL14.eglCreateWindowSurface(display, config, surface, NOTHING_MORE, 0)
    drawOn(window)
  }

  /** Lets the window go, which may be gone already. */
  fun leave() {
    if (window != EGL14.EGL_NO_SURFACE) {
      drawOn(nowhere)
      EGL14.eglDestroySurface(display, window)
      window = EGL14.EGL_NO_SURFACE
    }
  }

  /** Puts what was drawn on the screen. False when the window is gone. */
  fun show(): Boolean {
    val isShown = EGL14.eglSwapBuffers(display, window)
    check(isShown || EGL14.eglGetError() != EGL14.EGL_CONTEXT_LOST) { "The chip forgot the film" }
    return isShown
  }

  fun close() {
    leave()
    EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
    EGL14.eglDestroySurface(display, nowhere)
    EGL14.eglDestroyContext(display, context)
    EGL14.eglReleaseThread()
  }

  private fun drawOn(surface: EGLSurface) =
    check(EGL14.eglMakeCurrent(display, surface, surface, context)) { "This device draws no OpenGL ES 2" }
}
