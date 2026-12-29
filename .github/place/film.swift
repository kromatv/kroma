import AVFoundation

let out = URL(fileURLWithPath: CommandLine.arguments[1])
let writer = try AVAssetWriter(outputURL: out, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: 1280, AVVideoHeightKey: 720,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 3_000_000, AVVideoMaxKeyFrameIntervalDurationKey: 5],
])
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarFullRange,
  kCVPixelBufferWidthKey as String: 1280, kCVPixelBufferHeightKey as String: 720,
])
writer.add(input)
writer.startWriting()
writer.startSession(atSourceTime: .zero)
for index in 0..<(600 * 12) {
  while !input.isReadyForMoreMediaData { usleep(500) }
  var made: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &made)
  let picture = made!
  CVPixelBufferLockBaseAddress(picture, [])
  for plane in 0..<2 {
    let base = CVPixelBufferGetBaseAddressOfPlane(picture, plane)!
    let row = CVPixelBufferGetBytesPerRowOfPlane(picture, plane)
    for line in 0..<CVPixelBufferGetHeightOfPlane(picture, plane) {
      memset(base + line * row, Int32((line / 24 * 37 + index * 5) & 255), row)
    }
  }
  CVPixelBufferUnlockBaseAddress(picture, [])
  adaptor.append(picture, withPresentationTime: CMTime(value: CMTimeValue(index), timescale: 12))
}
input.markAsFinished()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
print("film", try FileManager.default.attributesOfItem(atPath: out.path)[.size]!, writer.status.rawValue)
