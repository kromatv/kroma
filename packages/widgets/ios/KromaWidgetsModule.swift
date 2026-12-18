import ExpoModulesCore
import Foundation

/**
 * Hands the widget extension what it draws: each kind's data file and the
 * images it names, in the App Group both processes share. WidgetKit knows each
 * kind as `tv.kroma.widget.<kind>`.
 */
public class KromaWidgetsModule: Module {
  private let store = WidgetStore()

  public func definition() -> ModuleDefinition {
    Name("KromaWidgets")

    AsyncFunction("publish") { (kind: String, json: String, images: [ImageRequest]) async throws in
      let downloads = try images.map(ImageDownload.init)
      try await self.store.publish(kind: kind, json: json, images: downloads)
    }

    AsyncFunction("clear") { () async throws in
      try await self.store.clear()
    }
  }
}

struct ImageRequest: Record {
  @Field var url: String = ""
  @Field var file: String = ""
  @Field var headers: [String: String]? = nil
}
