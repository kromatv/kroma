package expo.modules.roomcall

import com.facebook.react.bridge.ReactContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class RoomCallModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("RoomCall")

    View(FaceView::class) {
      Prop("track") { view: FaceView, track: FaceTrack? ->
        view.show(track?.found(appContext.reactContext as? ReactContext))
      }

      Prop("mirrored") { view: FaceView, mirrored: Boolean ->
        view.mirror(mirrored)
      }

      OnViewDestroys { view: FaceView -> view.release() }
    }
  }
}
