import AVFoundation
import QuartzCore

enum Way: String, CaseIterable { case whenReady, whileOpening, whileOpeningOnce }

let place = 400.0

final class Run: NSObject {
  let player = AVPlayer()
  let way: Way
  let url: URL
  let done: (String) -> Void
  let output = AVPlayerItemVideoOutput(pixelBufferAttributes: nil)
  var watch: NSKeyValueObservation?
  var timer: Timer?
  var began = 0.0
  var readyAt = -1.0
  var clockAtReady = -1.0
  var startSeenAt = -1.0

  init(_ way: Way, _ url: URL, _ done: @escaping (String) -> Void) {
    self.way = way; self.url = url; self.done = done
  }

  func now() -> Double { (CACurrentMediaTime() - began) * 1000 }

  func seek() {
    player.seek(to: CMTimeMakeWithSeconds(place, preferredTimescale: .max), toleranceBefore: .zero, toleranceAfter: .zero)
  }

  func open() {
    began = CACurrentMediaTime()
    let asset = AVURLAsset(url: url)
    Task {
      _ = try? await asset.load(.duration, .preferredTransform, .isPlayable)
      _ = try? await asset.load(.tracks)
      DispatchQueue.main.async { self.attach(asset) }
    }
  }

  func attach(_ asset: AVURLAsset) {
    let item = AVPlayerItem(asset: asset)
    item.add(output)
    watch = item.observe(\.status, options: [.new]) { [weak self] item, _ in
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.004) { self?.ready(item) }
    }
    player.replaceCurrentItem(with: item)
    if way != .whenReady {
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.002) { self.seek() }
    }
    timer = Timer.scheduledTimer(withTimeInterval: 0.002, repeats: true) { [weak self] _ in self?.look() }
  }

  func ready(_ item: AVPlayerItem) {
    guard item.status == .readyToPlay, readyAt < 0 else {
      if item.status == .failed { finish("failed \(String(describing: item.error))") }
      return
    }
    readyAt = now()
    clockAtReady = player.currentTime().seconds
    if way == .whenReady || (way == .whileOpening && clockAtReady < 0.5) { seek() }
    player.play()
  }

  func look() {
    var shown = CMTime.invalid
    let at = output.itemTime(forHostTime: CACurrentMediaTime())
    if output.hasNewPixelBuffer(forItemTime: at) {
      _ = output.copyPixelBuffer(forItemTime: at, itemTimeForDisplay: &shown)
    }
    if shown.isValid && shown.seconds < 5 && startSeenAt < 0 { startSeenAt = now() }
    if shown.isValid && shown.seconds >= place - 1 && player.rate > 0 && player.currentTime().seconds > place {
      finish(String(format: "%.0f", now()))
    } else if now() > 15000 {
      finish("never")
    }
  }

  func finish(_ at: String) {
    guard timer != nil else { return }
    timer?.invalidate(); timer = nil; watch = nil
    player.pause(); player.replaceCurrentItem(with: nil)
    done("\(way.rawValue) atPlace=\(at) ready=\(Int(readyAt)) clockAtReady=\(String(format: "%.2f", clockAtReady)) startSeen=\(Int(startSeenAt))")
  }
}

var queue: [(String, Way, URL)] = []
for _ in 0..<6 {
  for pair in CommandLine.arguments.dropFirst() {
    let parts = pair.split(separator: "=", maxSplits: 1).map(String.init)
    for way in Way.allCases { queue.append((parts[0], way, URL(string: parts[1])!)) }
  }
}
var current: Run?
func next() {
  guard !queue.isEmpty else { exit(0) }
  let (name, way, url) = queue.removeFirst()
  current = Run(way, url) { line in
    print(name, line); fflush(stdout)
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { next() }
  }
  current?.open()
}
next()
RunLoop.main.run()
