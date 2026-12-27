// swift-tools-version: 6.0
import PackageDescription

let package = Package(
  name: "TvRemote",
  platforms: [.iOS(.v17), .macOS(.v14)],
  products: [.library(name: "TvRemoteRules", targets: ["TvRemoteRules"])],
  targets: [
    .target(name: "TvRemoteRules", path: "Sources/Rules"),
    .testTarget(name: "TvRemoteRulesTests", dependencies: ["TvRemoteRules"], path: "Tests/TvRemoteRulesTests"),
  ]
)
