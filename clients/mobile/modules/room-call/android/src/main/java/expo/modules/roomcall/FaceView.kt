package expo.modules.roomcall

import android.content.Context
import android.graphics.SurfaceTexture
import android.view.TextureView
import com.oney.WebRTCModule.EglUtils
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import livekit.org.webrtc.EglBase
import livekit.org.webrtc.EglRenderer
import livekit.org.webrtc.GlRectDrawer
import livekit.org.webrtc.VideoTrack

/**
 * The moving picture of a face, filling its box. It draws in the app's own
 * window, so a round box cuts it round: the library's view is a window of its
 * own behind the app's, which nothing can cut.
 */
class FaceView(context: Context, appContext: AppContext) :
  ExpoView(context, appContext),
  TextureView.SurfaceTextureListener {
  private val renderer = EglRenderer("Face")
  private val picture = TextureView(context)
  private var track: VideoTrack? = null

  init {
    renderer.init(EglUtils.getRootEglBaseContext(), EglBase.CONFIG_PLAIN, GlRectDrawer())
    picture.isOpaque = false
    picture.surfaceTextureListener = this
    addView(picture)
  }

  fun show(next: VideoTrack?) {
    if (next === track) {
      return
    }
    unwatch()
    track = next
    if (isAttachedToWindow) {
      watch()
    }
  }

  fun mirror(mirrored: Boolean) = renderer.setMirror(mirrored)

  fun release() {
    show(null)
    renderer.release()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    watch()
  }

  override fun onDetachedFromWindow() {
    unwatch()
    super.onDetachedFromWindow()
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    val width = right - left
    val height = bottom - top
    picture.measure(
      MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY),
    )
    picture.layout(0, 0, width, height)
  }

  override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) {
    renderer.createEglSurface(surface)
    fill(width, height)
  }

  override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) =
    fill(width, height)

  override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean {
    renderer.releaseEglSurface(surface::release)
    return false
  }

  override fun onSurfaceTextureUpdated(surface: SurfaceTexture) = Unit

  private fun fill(width: Int, height: Int) {
    if (height > 0) {
      renderer.setLayoutAspectRatio(width.toFloat() / height)
    }
  }

  private fun watch() = whileKept { it.addSink(renderer) }

  private fun unwatch() = whileKept { it.removeSink(renderer) }

  /** Runs `act` on the track, unless the call let go of it meanwhile. */
  private fun whileKept(act: (VideoTrack) -> Unit) {
    try {
      track?.let(act)
    } catch (_: IllegalStateException) {
      track = null
    }
  }
}
