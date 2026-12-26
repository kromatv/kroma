import Foundation

struct ImageCache: Sendable {
  private let folder: URL?
  private let images: [String: WidgetPayloadImage]

  init(kind: String, images: [WidgetPayloadImage]) {
    folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?
      .appendingPathComponent("Widgets", isDirectory: true)
      .appendingPathComponent(kind, isDirectory: true)
    self.images = Dictionary(images.map { ($0.file, $0) }, uniquingKeysWith: { first, _ in first })
  }

  func file(named name: String) async -> URL? {
    guard let image = images[name], let request = Self.request(image), let folder,
      WidgetPayloadImage.isFileName(name)
    else {
      return nil
    }
    let file = folder.appendingPathComponent(name)
    if FileManager.default.fileExists(atPath: file.path) {
      return file
    }
    guard let data = try? await ImageLoader.download(request) else {
      return nil
    }
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return (try? data.write(to: file, options: .atomic)).map { file }
  }

  func removeOthers() {
    guard let folder, let files = try? FileManager.default.contentsOfDirectory(atPath: folder.path) else {
      return
    }
    for file in files where images[file] == nil {
      try? FileManager.default.removeItem(at: folder.appendingPathComponent(file))
    }
  }

  private static func request(_ image: WidgetPayloadImage) -> URLRequest? {
    guard WidgetPayloadImage.isWebURL(image.url), let url = URL(string: image.url) else {
      return nil
    }
    var request = URLRequest(url: url)
    for (field, value) in image.headers {
      request.setValue(value, forHTTPHeaderField: field)
    }
    return request
  }
}
