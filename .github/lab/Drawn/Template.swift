/// One family's layout; `href` is where a tap anywhere on the widget goes.
public struct FamilyTemplate: Decodable, Equatable, Sendable {
  public var href: TextValue?
  public var background: String?
  public var content: WidgetNode
}

/// A widget's name and description in the widget gallery, by locale.
public struct Gallery: Decodable, Equatable, Sendable {
  public var name: [String: String]
  public var description: [String: String]
}

public struct WidgetTemplate: Decodable, Equatable, Sendable {
  public var kind: String
  public var gallery: Gallery
  public var families: [Family: FamilyTemplate]
}

/// Everything needed to draw every widget, written once at build time.
public struct TemplateBundle: VersionedFile, Equatable, Sendable {
  public var version: Int
  public var tokens: Tokens
  public var widgets: [WidgetTemplate]

  public func widget(kind: String) -> WidgetTemplate? {
    widgets.first { $0.kind == kind }
  }
}

/// What the app hands a widget: its data, already localized.
public struct WidgetData: VersionedFile, Equatable, Sendable {
  public var version: Int
  public var kind: String
  public var updatedAt: String
  public var data: [String: JSONValue]
}
