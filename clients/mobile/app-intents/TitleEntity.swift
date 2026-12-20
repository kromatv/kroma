import AppIntents
internal import ExpoAppIntents
import Foundation

struct TitleEntity: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Title"
  static let defaultQuery = TitleQuery()

  var id: String
  @Property(title: "Name") var name: String
  var details: String?
  var otherNames: [String]
  var poster: String?

  var displayRepresentation: DisplayRepresentation {
    let image = SpotlightPosters.data(named: poster).map { DisplayRepresentation.Image(data: $0) }
    guard let details else {
      return DisplayRepresentation(title: "\(name)", image: image)
    }
    return DisplayRepresentation(title: "\(name)", subtitle: "\(details)", image: image)
  }

  init(record: AppIntentEntityRecord) {
    id = record.id
    details = record.subtitle
    otherNames = record.synonyms
    poster = record.metadata[TitleCatalog.posterKey]
    name = record.title
  }

  func answers(to search: String) -> Bool {
    ([name] + otherNames).contains { word in
      word.range(of: search, options: [.caseInsensitive, .diacriticInsensitive]) != nil
    }
  }
}

struct TitleQuery: EntityStringQuery {
  func entities(for identifiers: [TitleEntity.ID]) async throws -> [TitleEntity] {
    try await AppIntentEntityStore.shared
      .entities(ofKind: TitleCatalog.kind, matching: identifiers)
      .map(TitleEntity.init(record:))
  }

  func suggestedEntities() async throws -> [TitleEntity] {
    try await AppIntentEntityStore.shared
      .entities(ofKind: TitleCatalog.kind)
      .map(TitleEntity.init(record:))
  }

  func entities(matching string: String) async throws -> [TitleEntity] {
    let search = string.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !search.isEmpty else {
      return []
    }
    return try await suggestedEntities().filter { $0.answers(to: search) }
  }
}

enum TitleCatalog {
  static let kind = "title"
  static let posterKey = "poster"
  static let summaryKey = "summary"
}
