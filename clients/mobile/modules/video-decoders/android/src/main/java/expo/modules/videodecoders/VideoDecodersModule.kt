package expo.modules.videodecoders

import android.media.MediaCodecInfo
import android.media.MediaCodecInfo.CodecProfileLevel
import android.media.MediaCodecList
import android.media.MediaFormat
import android.os.Build
import androidx.annotation.RequiresApi
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Says whether the chip decodes AV1. Android 14 requires an AV1 decoder of every
 * phone, and a software one meets that, so having a decoder at all says nothing
 * of a 4K film.
 */
class VideoDecodersModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("VideoDecoders")

    Constant("decodesAv1") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && chipDecodes(AV1_FILM)
    }
  }
}

private const val AV1 = MediaFormat.MIMETYPE_VIDEO_AV1

private val AV1_FILM: MediaFormat
  @RequiresApi(Build.VERSION_CODES.Q)
  get() = MediaFormat.createVideoFormat(AV1, 3840, 2160).apply {
    setInteger(MediaFormat.KEY_PROFILE, CodecProfileLevel.AV1ProfileMain10)
  }

@RequiresApi(Build.VERSION_CODES.Q)
private fun chipDecodes(film: MediaFormat): Boolean =
  MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos
    .filter { !it.isEncoder && it.isHardwareAccelerated && it.takesAv1() }
    .any { it.getCapabilitiesForType(AV1).isFormatSupported(film) }

private fun MediaCodecInfo.takesAv1(): Boolean =
  supportedTypes.any { it.equals(AV1, ignoreCase = true) }
