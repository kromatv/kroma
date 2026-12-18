import AppIntents
@preconcurrency import CoreSpotlight
internal import ExpoAppIntents
import UniformTypeIdentifiers

extension TitleEntity: AppIntentEntityRecordConvertible {}

@available(iOS 18.0, *)
extension TitleEntity: IndexedEntity {
  var attributeSet: CSSearchableItemAttributeSet {
    let attributes = CSSearchableItemAttributeSet(contentType: .movie)
    attributes.title = name
    attributes.displayName = name
    attributes.contentDescription = details
    attributes.alternateNames = otherNames
    attributes.keywords = otherNames
    return attributes
  }
}
