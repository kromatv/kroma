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

  /// Downloads the posters of `posters` (file name to URL) not kept yet and drops
  /// every kept one it no longer lists. Returns how many it added.
  static func keep(_ posters: [String: String]) async -> Int {
    let manager = FileManager.default
    try? manager.createDirectory(at: folder, withIntermediateDirectories: true)
    removeFiles(except: Set(posters.keys))
    let missing = posters.filter { !manager.fileExists(atPath: file(named: $0.key).path) }
    return await download(missing.map { Poster(name: $0.key, url: $0.value) })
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

  private static func removeFiles(except kept: Set<String>) {
    let manager = FileManager.default
    let files = (try? manager.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    for file in files where !kept.contains(file.deletingPathExtension().lastPathComponent) {
      try? manager.removeItem(at: file)
    }
  }

  private static func download(_ posters: [Poster]) async -> Int {
    await withTaskGroup(of: Bool.self) { group in
      var queue = posters.makeIterator()
      for _ in 0..<parallel {
        if let poster = queue.next() {
          group.addTask { await save(poster) }
        }
      }
      var added = 0
      while let saved = await group.next() {
        added += saved ? 1 : 0
        if let poster = queue.next() {
          group.addTask { await save(poster) }
        }
      }
      return added
    }
  }

  private static func save(_ poster: Poster) async -> Bool {
    guard let url = URL(string: poster.url),
      let loaded = try? await URLSession.shared.data(from: url),
      (loaded.1 as? HTTPURLResponse)?.statusCode == 200,
      let jpeg = thumbnail(of: loaded.0)
    else {
      return false
    }
    return (try? jpeg.write(to: file(named: poster.name), options: .atomic)) != nil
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
