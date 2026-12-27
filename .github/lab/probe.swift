import AVFoundation
import Foundation

func since(_ start: Date) -> String { String(format: "%.0f ms", Date().timeIntervalSince(start) * 1000) }

func look(_ path: String, _ mime: String?) async {
  let url = URL(fileURLWithPath: path)
  let options: [String: Any]? = mime.map { [AVURLAssetOverrideMIMETypeKey: $0] }
  let name = url.lastPathComponent + (mime == nil ? "" : " as " + mime!)
  let start = Date()
  let asset = AVURLAsset(url: url, options: options)
  do {
    let (length, tracks, playable) = try await asset.load(.duration, .tracks, .isPlayable)
    print("\(name): opened in \(since(start)), \(Int(length.seconds)) s, playable \(playable), \(tracks.map { $0.mediaType.rawValue })")
    if let group = try await asset.loadMediaSelectionGroup(for: .legible) {
      print("  subtitles \(group.options.map { $0.displayName })")
    }
    let stills = AVAssetImageGenerator(asset: asset)
    stills.requestedTimeToleranceBefore = .zero
    stills.requestedTimeToleranceAfter = .zero
    let far = Date()
    let still = try await stills.image(at: CMTime(seconds: length.seconds * 0.9, preferredTimescale: 600))
    print("  picture at 90 % in \(since(far)): \(still.image.width)x\(still.image.height) at \(Int(still.actualTime.seconds)) s")
  } catch {
    print("\(name): FAILED after \(since(start)): \((error as NSError).domain) \((error as NSError).code) \(error.localizedDescription)")
    return
  }
  let again = Date()
  let item = AVPlayerItem(asset: AVURLAsset(url: url, options: options))
  let player = AVPlayer(playerItem: item)
  player.isMuted = true
  player.play()
  for _ in 0..<150 where player.currentTime().seconds < 0.3 { try? await Task.sleep(nanoseconds: 100_000_000) }
  print("  plays: \(String(format: "%.1f", player.currentTime().seconds)) s after \(since(again)), status \(item.status.rawValue) \(item.error?.localizedDescription ?? "")")
  let jump = Date()
  let landed = await player.seek(to: CMTime(seconds: item.duration.seconds * 0.8, preferredTimescale: 600))
  let from = player.currentTime().seconds
  for _ in 0..<150 where player.currentTime().seconds < from + 0.3 { try? await Task.sleep(nanoseconds: 100_000_000) }
  print("  seek \(landed) from \(Int(from)) to \(String(format: "%.1f", player.currentTime().seconds)) s in \(since(jump))")
}

@main struct Probe {
  static func main() async {
    for path in CommandLine.arguments.dropFirst() {
      let known = ["mp4", "m4v", "mov"].contains((path as NSString).pathExtension)
      await look(path, nil)
      if !known { await look(path, "video/mp4") }
    }
  }
}
