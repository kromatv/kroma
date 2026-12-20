@preconcurrency import CoreSpotlight
import CryptoKit
internal import ExpoAppIntents
import Foundation
import UniformTypeIdentifiers

/// The library's titles as Spotlight results of the app's own, each under the
/// catalog id of its title, so a tap opens the app on that title even when the
/// app is not running.
enum SpotlightTitles {
  private static let indexName = "tv.kroma.titles"
  private static let batchSize = 100
  private static let format: UInt8 = 1

  /// Puts the stored title catalog in Spotlight, posters and summaries included,
  /// unless Spotlight already holds exactly that.
  static func show() async throws {
    let records = try await AppIntentEntityStore.shared.entities(ofKind: TitleCatalog.kind)
    let posters = SpotlightPosters.kept
    let state = fingerprint(records, posters: posters)
    let index = CSSearchableIndex(name: indexName)
    guard await lastState(of: index) != state else {
      return
    }
    try? await CSSearchableIndex.default().deleteAllSearchableItems()
    index.beginBatch()
    index.deleteSearchableItems(withDomainIdentifiers: [TitleCatalog.kind], completionHandler: nil)
    let items = records.map { item($0, poster: posters) }
    for start in stride(from: 0, to: items.count, by: batchSize) {
      let batch = Array(items[start..<min(start + batchSize, items.count)])
      index.indexSearchableItems(batch, completionHandler: nil)
    }
    try await index.endBatch(withClientState: state)
  }

  private static func item(
    _ record: AppIntentEntityRecord,
    poster kept: Set<String>
  ) -> CSSearchableItem {
    let attributes = CSSearchableItemAttributeSet(contentType: .movie)
    attributes.title = record.title
    attributes.displayName = record.title
    attributes.contentDescription = description(of: record)
    attributes.alternateNames = record.synonyms
    attributes.keywords = record.synonyms
    if let poster = record.metadata[TitleCatalog.posterKey], kept.contains(poster) {
      attributes.thumbnailData = SpotlightPosters.data(named: poster)
    }
    return CSSearchableItem(
      uniqueIdentifier: record.id,
      domainIdentifier: TitleCatalog.kind,
      attributeSet: attributes
    )
  }

  private static func description(of record: AppIntentEntityRecord) -> String? {
    let lines = [record.subtitle, record.metadata[TitleCatalog.summaryKey]].compactMap { $0 }
    return lines.isEmpty ? nil : lines.joined(separator: "\n")
  }

  private static func fingerprint(
    _ records: [AppIntentEntityRecord],
    posters: Set<String>
  ) -> Data {
    let encoder = JSONEncoder()
    encoder.outputFormatting = .sortedKeys
    var body = (try? encoder.encode(records)) ?? Data()
    body.append(contentsOf: posters.sorted().joined(separator: "\n").utf8)
    body.append(format)
    return Data(SHA256.hash(data: body))
  }

  private static func lastState(of index: CSSearchableIndex) async -> Data? {
    await withCheckedContinuation { done in
      index.fetchLastClientState { state, _ in
        done.resume(returning: state)
      }
    }
  }
}
