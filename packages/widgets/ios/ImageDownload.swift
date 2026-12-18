import Foundation

struct ImageDownload: Sendable {
  let url: URL
  let file: String
  let headers: [String: String]

  init(_ request: ImageRequest) throws {
    guard let url = URL(string: request.url), url.scheme == "http" || url.scheme == "https" else {
      throw WidgetStoreError.badImageURL(request.url)
    }
    guard WidgetFolders.isFileName(request.file) else {
      throw WidgetStoreError.badFileName(request.file)
    }
    self.url = url
    self.file = request.file
    self.headers = request.headers ?? [:]
  }

  func fetch(into folder: URL) async {
    let destination = folder.appendingPathComponent(file)
    guard !FileManager.default.fileExists(atPath: destination.path), let data = try? await download() else {
      return
    }
    try? data.write(to: destination, options: .atomic)
  }

  private func download() async throws -> Data {
    var request = URLRequest(url: url)
    for (field, value) in headers {
      request.setValue(value, forHTTPHeaderField: field)
    }
    let (data, response) = try await URLSession.shared.data(for: request)
    guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
      throw WidgetStoreError.downloadFailed(url)
    }
    return data
  }
}
