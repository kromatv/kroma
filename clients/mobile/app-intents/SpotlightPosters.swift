import Foundation
import UIKit

/// The posters Siri, Shortcuts and Spotlight show beside the library's titles,
/// kept as small JPEG files in the app's caches under the names the catalog
/// gives them.
enum SpotlightPosters {
  private static let width: CGFloat = 180
  private static let parallel = 6

  /// The poster kept under `name`, or nil when none is.
  static func data(named name: String?) -> Data? {
    guard let name else {
      return nil
    }
    return try? Data(contentsOf: file(named: name))
  }

  /// The names of every poster kept on the device.
  static var kept: Set<String> {
    let manager = FileManager.default
    let files = (try? manager.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    return Set(files.map { $0.deletingPathExtension().lastPathComponent })
  }

  /// Downloads the posters of `posters` (file name to URL) not kept yet and drops
  /// every kept one it no longer lists.
  static func keep(_ posters: [String: String]) async {
    let manager = FileManager.default
    try? manager.createDirectory(at: folder, withIntermediateDirectories: true)
    removeFiles(except: Set(posters.keys))
    let missing = posters.filter { !manager.fileExists(atPath: file(named: $0.key).path) }
    await download(missing.map { Poster(name: $0.key, url: $0.value) })
  }

  private struct Poster: Sendable {
    let name: String
    let url: String
  }

  private static var folder: URL {
    FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("SpotlightPosters", isDirectory: true)
  }

  private static func file(named name: String) -> URL {
    folder.appendingPathComponent(name).appendingPathExtension("jpg")
  }

  private static func removeFiles(except listed: Set<String>) {
    for name in kept.subtracting(listed) {
      try? FileManager.default.removeItem(at: file(named: name))
    }
  }

  private static func download(_ posters: [Poster]) async {
    await withTaskGroup(of: Void.self) { group in
      var queue = posters.makeIterator()
      for _ in 0..<parallel {
        if let poster = queue.next() {
          group.addTask { await save(poster) }
        }
      }
      while await group.next() != nil {
        if let poster = queue.next() {
          group.addTask { await save(poster) }
        }
      }
    }
  }

  private static func save(_ poster: Poster) async {
    guard let url = URL(string: poster.url),
      let loaded = try? await URLSession.shared.data(from: url),
      (loaded.1 as? HTTPURLResponse)?.statusCode == 200,
      let jpeg = thumbnail(of: loaded.0)
    else {
      return
    }
    try? jpeg.write(to: file(named: poster.name), options: .atomic)
  }

  private static func thumbnail(of data: Data) -> Data? {
    guard let image = UIImage(data: data), image.size.width > 0 else {
      return nil
    }
    let scale = min(1, width / image.size.width)
    let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let drawn = UIGraphicsImageRenderer(size: size, format: format).image { _ in
      image.draw(in: CGRect(origin: .zero, size: size))
    }
    return drawn.jpegData(compressionQuality: 0.75)
  }
}
