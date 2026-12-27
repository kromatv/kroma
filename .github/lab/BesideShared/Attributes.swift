import ActivityKit

struct BesideAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var name: String
  }
}
