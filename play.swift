import AVFoundation
import Foundation

let names = Array(CommandLine.arguments.dropFirst())

func number(_ buffer: CVPixelBuffer) -> (Int, String) {
    CVPixelBufferLockBaseAddress(buffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
    let wide = CVPixelBufferGetWidthOfPlane(buffer, 0), high = CVPixelBufferGetHeightOfPlane(buffer, 0)
    let stride = CVPixelBufferGetBytesPerRowOfPlane(buffer, 0)
    let kind = CVPixelBufferGetPixelFormatType(buffer)
    let base = CVPixelBufferGetBaseAddressOfPlane(buffer, 0)!.assumingMemoryBound(to: UInt8.self)
    var said = 0
    for bit in 0..<12 {
        let x = wide * (2 * bit + 1) / 32, y = high / 4
        if base[y * stride + x] > 120 { said |= 1 << bit }
    }
    let four = withUnsafeBytes(of: kind.bigEndian) { String(decoding: $0, as: UTF8.self) }
    return (said, "\(wide)x\(high) \(four)")
}

func turn(_ seconds: Double) { RunLoop.main.run(until: Date(timeIntervalSinceNow: seconds)) }

for name in names {
    print("== \(name)")
    let asset = AVURLAsset(url: URL(fileURLWithPath: name))
    let item = AVPlayerItem(asset: asset)
    let output = AVPlayerItemVideoOutput(pixelBufferAttributes: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange
    ])
    item.add(output)
    let player = AVPlayer(playerItem: item)
    var wait = 0.0
    while item.status == .unknown && wait < 20 { turn(0.1); wait += 0.1 }
    print("status", item.status.rawValue, item.error.map { "\($0)" } ?? "", "seconds", CMTimeGetSeconds(item.duration))
    for track in asset.tracks(withMediaType: .video) {
        print("formats", track.formatDescriptions.map { given -> String in
            let format = given as! CMFormatDescription
            let size = CMVideoFormatDescriptionGetDimensions(format)
            let four = withUnsafeBytes(of: CMFormatDescriptionGetMediaSubType(format).bigEndian) { String(decoding: $0, as: UTF8.self) }
            return "\(four) \(size.width)x\(size.height)"
        }, "playable", track.isPlayable, "decodable", track.isDecodable)
    }
    if item.status != .readyToPlay { continue }

    var seen: [(Int, Int, String)] = [], stood = 0.0, last = Date()
    player.play()
    let begun = Date()
    while CMTimeGetSeconds(player.currentTime()) < CMTimeGetSeconds(item.duration) - 0.1 && Date().timeIntervalSince(begun) < 60 {
        turn(0.008)
        if player.timeControlStatus != .playing { stood += Date().timeIntervalSince(last) }
        last = Date()
        let at = output.itemTime(forHostTime: CACurrentMediaTime())
        if output.hasNewPixelBuffer(forItemTime: at), let buffer = output.copyPixelBuffer(forItemTime: at, itemTimeForDisplay: nil) {
            let (said, look) = number(buffer)
            seen.append((Int((CMTimeGetSeconds(at) * 24).rounded(.down)), said, look))
        }
    }
    let shown = Set(seen.map { $0.1 }), most = Int((CMTimeGetSeconds(item.duration) * 24).rounded())
    let missing = (0..<most).filter { !shown.contains($0) }
    print("played in", Date().timeIntervalSince(begun), "stood", stood, "pictures", shown.count, "of", most, "error", item.error.map { "\($0)" } ?? "none")
    print("not seen", missing.prefix(60))
    print("off by more than one", seen.filter { abs($0.0 - $0.1) > 1 }.prefix(20).map { "\($0.0):\($0.1)" })
    var looks: [(String, Int)] = []
    for one in seen where looks.last?.0 != one.2 { looks.append((one.2, one.1)) }
    print("looks", looks.map { "\($0.0) from \($0.1)" })
    player.pause()

    for target in [100, 194, 195, 196, 391, 392, 587, 588, 589, 783, 784, 785, 979, 980, 981, 1174, 1175, 1176, 1370, 1371, 1372, 900] {
        var is_there = false
        let time = CMTime(value: CMTimeValue(target * 1000 + 500), timescale: 24000)
        player.seek(to: time, toleranceBefore: .zero, toleranceAfter: .zero) { is_there = $0 }
        let from = Date()
        while !is_there && Date().timeIntervalSince(from) < 10 { turn(0.01) }
        var got = -1
        while Date().timeIntervalSince(from) < 10 {
            if output.hasNewPixelBuffer(forItemTime: time), let buffer = output.copyPixelBuffer(forItemTime: time, itemTimeForDisplay: nil) { got = number(buffer).0; break }
            turn(0.01)
        }
        print("jump to", target, "shows", got, "after", String(format: "%.2f", Date().timeIntervalSince(from)))
    }
}
