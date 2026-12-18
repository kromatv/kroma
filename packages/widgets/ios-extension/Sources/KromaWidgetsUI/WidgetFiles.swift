import Foundation

enum WidgetFiles {
  static let appGroup = "group.tv.kroma"

  static let templates: TemplateBundle? = Bundle.main
    .url(forResource: "widget-templates", withExtension: "json")
    .flatMap { try? Data(contentsOf: $0) }
    .flatMap { try? TemplateBundle.decode($0) }

  static func data(kind: String) -> WidgetData? {
    guard let file = folder("data")?.appendingPathComponent("\(kind).json"),
      let json = try? Data(contentsOf: file)
    else {
      return nil
    }
    return try? WidgetData.decode(json)
  }

  static func image(named name: String) -> URL? {
    guard !name.isEmpty, !name.contains("/"), name != ".", name != ".." else {
      return nil
    }
    return folder("images")?.appendingPathComponent(name)
  }

  private static func folder(_ name: String) -> URL? {
    FileManager.default
      .containerURL(forSecurityApplicationGroupIdentifier: appGroup)?
      .appendingPathComponent("Widgets", isDirectory: true)
      .appendingPathComponent(name, isDirectory: true)
  }
}
