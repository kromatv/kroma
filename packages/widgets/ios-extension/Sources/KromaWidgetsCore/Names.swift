public enum SpaceName: String, Codable, CodingKeyRepresentable, Sendable {
  case zero = "none"
  case xs, sm, md, lg, xl
}

public enum RadiusName: String, Codable, CodingKeyRepresentable, Sendable {
  case zero = "none"
  case sm, md, lg, xl, pill
}

public enum TextRole: String, Codable, Sendable {
  case heading, title, subtitle, detail
}

public enum StackAxis: String, Codable, Sendable {
  case column, row, layer
}

public enum StackAlign: String, Codable, Sendable {
  case start, center, end, stretch
}

public enum Justify: String, Codable, Sendable {
  case start, center, end, between
}

public enum TextAlign: String, Codable, Sendable {
  case start, center, end
}

public enum ImageFit: String, Codable, Sendable {
  case cover, contain
}

/// The sizes a widget can be placed at: three Home Screen sizes, the iPad's
/// extra large, and the three Lock Screen accessories.
public enum Family: String, Codable, CodingKeyRepresentable, CaseIterable, Sendable {
  case small, medium, large, extraLarge, circular, rectangular, inline
}
