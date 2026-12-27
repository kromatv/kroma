import Foundation
import ImageIO
import UniformTypeIdentifiers

/** The picture beside a Live Activity, kept small in the keychain group its views
 read: they cannot fetch one, and ActivityKit refuses a picture larger than the
 activity. */
enum ActivityPicture {
  private static let longestSide = 200
  private static let quality = 0.8
  private static let waits: [Duration] = [.seconds(1), .seconds(3), .seconds(10), .zero]

  /** The picture at `image`, asked for again when the connection breaks, as it does
   when the app leaves the screen in the middle of it. */
  static func fetch(_ image: WidgetPayloadImage) async -> Data? {
    guard WidgetPayloadImage.isWebURL(image.url), let url = URL(string: image.url) else {
      return nil
    }
    var request = URLRequest(url: url, timeoutInterval: 10)
    image.headers.forEach { request.setValue($0.value, forHTTPHeaderField: $0.key) }
    for wait in waits {
      if let (data, response) = try? await URLSession.shared.data(for: request) {
        let isThere = (response as? HTTPURLResponse)?.statusCode == 200
        return isThere ? thumbnail(of: data) : nil
      }
      try? await Task.sleep(for: wait)
    }
    return nil
  }

  static func keep(_ jpeg: Data, for kind: String) -> Bool {
    let account = KromaActivityAttributes.pictureAccount(kind)
    return (try? SharedKeychain.widgets.write(jpeg, account: account)) != nil
  }

  private static func thumbnail(of data: Data) -> Data? {
    let shrunk: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: longestSide,
    ]
    let jpeg = NSMutableData()
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
      let image = CGImageSourceCreateThumbnailAtIndex(source, 0, shrunk as CFDictionary),
      let file = CGImageDestinationCreateWithData(jpeg, UTType.jpeg.identifier as CFString, 1, nil)
    else {
      return nil
    }
    CGImageDestinationAddImage(file, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
    return CGImageDestinationFinalize(file) ? jpeg as Data : nil
  }
}
