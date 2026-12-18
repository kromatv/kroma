import Foundation

struct WidgetFolders {
  static let appGroup = "group.tv.kroma"

  let root: URL
  let data: URL
  let images: URL

  init() throws {
    guard let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.appGroup) else {
      throw WidgetStoreError.noAppGroup
    }
    root = container.appendingPathComponent("Widgets", isDirectory: true)
    data = root.appendingPathComponent("data", isDirectory: true)
    images = root.appendingPathComponent("images", isDirectory: true)
  }

  static func isKind(_ kind: String) -> Bool {
    kind.range(of: "^[a-z][a-z0-9-]*$", options: .regularExpression) != nil
  }

  static func isFileName(_ name: String) -> Bool {
    !name.isEmpty && !name.hasPrefix(".") && !name.contains("/")
  }

  func create() throws {
    for folder in [data, images] {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    }
  }

  func dataFile(kind: String) -> URL {
    data.appendingPathComponent("\(kind).json")
  }

  func removeImages(keeping kept: Set<String>) {
    let files = (try? FileManager.default.contentsOfDirectory(atPath: images.path)) ?? []
    for file in files where !kept.contains(file) {
      try? FileManager.default.removeItem(at: images.appendingPathComponent(file))
    }
  }

  func namedInData() -> Set<String> {
    let files = (try? FileManager.default.contentsOfDirectory(at: data, includingPropertiesForKeys: nil)) ?? []
    return files.reduce(into: Set<String>()) { names, file in
      guard let json = try? Data(contentsOf: file), let value = try? JSONSerialization.jsonObject(with: json) else {
        return
      }
      names.formUnion(Self.strings(in: value))
    }
  }

  private static func strings(in value: Any) -> [String] {
    switch value {
    case let text as String:
      return [text]
    case let list as [Any]:
      return list.flatMap(strings(in:))
    case let object as [String: Any]:
      return object.values.flatMap(strings(in:))
    default:
      return []
    }
  }
}
