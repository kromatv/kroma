import CoreGraphics
import Foundation
import ImageIO
import UIKit

enum ImageLoader {
  private static let session: URLSession = {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.timeoutIntervalForRequest = 15
    return URLSession(configuration: configuration)
  }()

  static func load(_ nodes: [ImageNode<String>], within familySize: CGSize, from cache: ImageCache) async -> [String: CGImage] {
    let scale = await MainActor.run { UIScreen.main.scale }
    let longest = max(familySize.width, familySize.height)
    let pixels = nodes.reduce(into: [String: Int]()) { sizes, node in
      sizes[node.source] = max(sizes[node.source] ?? 0, pixelSize(node, longest: longest, scale: scale))
    }
    var images: [String: CGImage] = [:]
    for (source, size) in pixels {
      images[source] = await image(source, maxPixels: size, cache: cache)
    }
    return images
  }

  private static func pixelSize(_ node: ImageNode<String>, longest: CGFloat, scale: CGFloat) -> Int {
    let points = node.width.map { min(longest, CGFloat($0 * max(1, 1 / (node.aspect ?? 1)))) } ?? longest
    return Int((points * scale).rounded(.up))
  }

  private static func image(_ source: String, maxPixels: Int, cache: ImageCache) async -> CGImage? {
    guard let imageSource = await imageSource(source, cache: cache) else {
      return nil
    }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceShouldCacheImmediately: true,
      kCGImageSourceThumbnailMaxPixelSize: maxPixels,
    ]
    return CGImageSourceCreateThumbnailAtIndex(imageSource, 0, options as CFDictionary)
  }

  private static func imageSource(_ source: String, cache: ImageCache) async -> CGImageSource? {
    if WidgetPayloadImage.isWebURL(source), let url = URL(string: source) {
      guard let data = try? await download(URLRequest(url: url)) else {
        return nil
      }
      return CGImageSourceCreateWithData(data as CFData, nil)
    }
    guard let file = await cache.file(named: source) else {
      return nil
    }
    return CGImageSourceCreateWithURL(file as CFURL, nil)
  }

  static func download(_ request: URLRequest) async throws -> Data {
    let (data, response) = try await session.data(for: request)
    guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
      throw URLError(.badServerResponse)
    }
    return data
  }
}
