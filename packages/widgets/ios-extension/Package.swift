// swift-tools-version: 6.0
import PackageDescription

let package = Package(
  name: "KromaWidgets",
  platforms: [.iOS(.v17), .macOS(.v14)],
  products: [.library(name: "KromaWidgetsCore", targets: ["KromaWidgetsCore"])],
  targets: [
    .target(name: "KromaWidgetsCore"),
    .testTarget(name: "KromaWidgetsCoreTests", dependencies: ["KromaWidgetsCore"]),
  ]
)
