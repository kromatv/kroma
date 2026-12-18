import ExpoModulesCore
import Foundation

/**
 * Hands the widget extension what it draws: each kind's data and where the
 * images it names come from, in a keychain group both processes share.
 * WidgetKit knows each kind as `tv.kroma.widget.<kind>`.
 */
public class KromaWidgetsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KromaWidgets")

    AsyncFunction("publish") { (kind: String, json: String, images: [ImageRequest]) throws in
      try WidgetStore.publish(kind: kind, json: json, images: images.map(\.payloadImage))
    }

    AsyncFunction("clear") { () throws in
      try WidgetStore.clear()
    }
  }
}

struct ImageRequest: Record {
  @Field var url: String = ""
  @Field var file: String = ""
  @Field var headers: [String: String]? = nil

  var payloadImage: WidgetPayloadImage {
    WidgetPayloadImage(file: file, url: url, headers: headers ?? [:])
  }
}
