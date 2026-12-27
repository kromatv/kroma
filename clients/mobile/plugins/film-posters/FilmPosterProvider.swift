import QuickLookThumbnailing
import UIKit

final class FilmPosterProvider: QLThumbnailProvider {
  override func provideThumbnail(
    for request: QLFileThumbnailRequest,
    _ handler: @escaping (QLThumbnailReply?, Error?) -> Void
  ) {
    guard
      let data = FilmFile.part("poster", in: request.fileURL),
      let poster = UIImage(data: data),
      poster.size.width > 0, poster.size.height > 0
    else {
      handler(nil, nil)
      return
    }
    let size = Self.fit(poster.size, in: request.maximumSize)
    handler(
      QLThumbnailReply(contextSize: size) {
        poster.draw(in: CGRect(origin: .zero, size: size))
        return true
      },
      nil
    )
  }

  private static func fit(_ size: CGSize, in room: CGSize) -> CGSize {
    let scale = min(room.width / size.width, room.height / size.height)
    return CGSize(width: size.width * scale, height: size.height * scale)
  }
}
