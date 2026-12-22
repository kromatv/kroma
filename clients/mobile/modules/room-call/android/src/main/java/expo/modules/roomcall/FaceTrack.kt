package expo.modules.roomcall

import com.facebook.react.bridge.ReactContext
import com.oney.WebRTCModule.WebRTCModule
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import livekit.org.webrtc.VideoTrack

private const val THIS_PHONE = -1

/** The picture a face is drawn from: a track of the connection `peer`, or of this phone's camera. */
class FaceTrack : Record {
  @Field val id: String = ""

  @Field val peer: Int = THIS_PHONE

  fun found(context: ReactContext?): VideoTrack? =
    context?.getNativeModule(WebRTCModule::class.java)?.getTrack(peer, id) as? VideoTrack
}
