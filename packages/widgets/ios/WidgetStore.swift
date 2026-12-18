import Foundation
import WidgetKit

enum WidgetStoreError: Error {
  case noAppGroup
  case badKind(String)
  case badData(String)
  case badImageURL(String)
  case badFileName(String)
  case downloadFailed(URL)
}

actor WidgetStore {
  private static let kindPrefix = "tv.kroma.widget."

  private var pendingImages: [String: Int] = [:]

  func publish(kind: String, json: String, images: [ImageDownload]) async throws {
    guard WidgetFolders.isKind(kind) else {
      throw WidgetStoreError.badKind(kind)
    }
    let data = Data(json.utf8)
    guard (try? JSONSerialization.jsonObject(with: data)) is [String: Any] else {
      throw WidgetStoreError.badData(kind)
    }
    let folders = try WidgetFolders()
    try folders.create()
    hold(images.map(\.file))
    defer { release(images.map(\.file)) }
    for image in images {
      await image.fetch(into: folders.images)
    }
    try data.write(to: folders.dataFile(kind: kind), options: .atomic)
    folders.removeImages(keeping: folders.namedInData().union(pendingImages.keys))
    WidgetCenter.shared.reloadTimelines(ofKind: Self.kindPrefix + kind)
  }

  func clear() throws {
    let folders = try WidgetFolders()
    if FileManager.default.fileExists(atPath: folders.root.path) {
      try FileManager.default.removeItem(at: folders.root)
    }
    WidgetCenter.shared.reloadAllTimelines()
  }

  private func hold(_ files: [String]) {
    for file in files {
      pendingImages[file, default: 0] += 1
    }
  }

  private func release(_ files: [String]) {
    for file in files {
      pendingImages[file, default: 1] -= 1
      if pendingImages[file] == 0 {
        pendingImages[file] = nil
      }
    }
  }
}
