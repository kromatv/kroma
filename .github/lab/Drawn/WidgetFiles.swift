import Foundation

enum WidgetFiles {
  static let templates: TemplateBundle? = Bundle.main
    .url(forResource: "widget-templates", withExtension: "json")
    .flatMap { try? Data(contentsOf: $0) }
    .flatMap { try? TemplateBundle.decode($0) }

  static func payload(kind: String) -> WidgetPayload? {
    SharedKeychain.widgets.read(account: kind).flatMap { try? JSONDecoder().decode(WidgetPayload.self, from: $0) }
  }
}
