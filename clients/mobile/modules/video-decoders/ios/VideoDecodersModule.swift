import CoreMedia
import ExpoModulesCore
import VideoToolbox

/**
 Says whether the chip decodes AV1. AVPlayer has no software decoder for it, so
 a device without the block, any iPhone before the 15 Pro, shows no picture.
 */
public class VideoDecodersModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VideoDecoders")

    Constant("decodesAv1") {
      VTIsHardwareDecodeSupported(kCMVideoCodecType_AV1)
    }
  }
}
