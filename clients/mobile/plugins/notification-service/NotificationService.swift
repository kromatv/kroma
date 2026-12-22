import UIKit
import UserNotifications

final class NotificationService: UNNotificationServiceExtension {
  private let queue = DispatchQueue(label: "tv.kroma.app.NotificationService")
  private var deliver: ((UNNotificationContent) -> Void)?
  private var content: UNMutableNotificationContent?
  private var download: URLSessionDataTask?

  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
  ) {
    guard let content = request.content.mutableCopy() as? UNMutableNotificationContent else {
      contentHandler(request.content)
      return
    }
    content.unseal(with: SharedKeychain.push.read(account: SharedKeychain.pushKeys))
    guard let url = Self.pictureURL(in: content.userInfo) else {
      contentHandler(content)
      return
    }
    let task = URLSession.shared.dataTask(with: url) { [weak self] data, response, _ in
      self?.received(Self.picture(data, response))
    }
    queue.sync {
      deliver = contentHandler
      self.content = content
      download = task
    }
    task.resume()
  }

  override func serviceExtensionTimeWillExpire() {
    queue.sync {
      download?.cancel()
      finish(with: nil)
    }
  }

  private func received(_ picture: UNNotificationAttachment?) {
    queue.async { self.finish(with: picture) }
  }

  private func finish(with picture: UNNotificationAttachment?) {
    guard let deliver, let content else {
      return
    }
    self.deliver = nil
    if let picture {
      content.attachments = [picture]
    }
    deliver(content)
  }

  private static func pictureURL(in userInfo: [AnyHashable: Any]) -> URL? {
    guard
      let text = userInfo["imageUrl"] as? String,
      let url = URL(string: text),
      url.scheme == "https" || url.scheme == "http"
    else {
      return nil
    }
    return url
  }

  private static func picture(_ data: Data?, _ response: URLResponse?) -> UNNotificationAttachment? {
    guard
      (response as? HTTPURLResponse)?.statusCode == 200,
      let data,
      let jpeg = UIImage(data: data)?.jpegData(compressionQuality: 0.85)
    else {
      return nil
    }
    let file = FileManager.default.temporaryDirectory
      .appendingPathComponent(UUID().uuidString)
      .appendingPathExtension("jpg")
    guard (try? jpeg.write(to: file)) != nil else {
      return nil
    }
    return try? UNNotificationAttachment(identifier: "picture", url: file)
  }
}
