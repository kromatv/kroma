import SwiftUI
import UIKit
import WidgetKit

extension Color {
  init(_ rgba: RGBA) {
    self.init(.sRGB, red: rgba.red, green: rgba.green, blue: rgba.blue, opacity: rgba.alpha)
  }
}

extension Tokens {
  func swiftUIColor(_ name: String?) -> Color? {
    color(name).map(Color.init)
  }

  func ink(_ name: String, in mode: WidgetRenderingMode) -> Color? {
    guard let rgba = color(name) else {
      return nil
    }
    return mode == .fullColor ? Color(rgba) : Color.white.opacity(rgba.alpha)
  }

  var ground: Color {
    swiftUIColor("bg") ?? .black
  }

  var amber: Color {
    swiftUIColor("accent") ?? .orange
  }
}

extension Optional where Wrapped == Tokens {
  var ground: Color {
    self?.ground ?? .black
  }

  var amber: Color {
    self?.amber ?? .orange
  }
}

extension TypeStyle {
  var font: Font {
    .system(size: size, weight: fontWeight)
  }

  var extraLineSpacing: CGFloat {
    max(0, lineHeight - UIFont.systemFont(ofSize: size).lineHeight)
  }

  private var fontWeight: Font.Weight {
    switch weight {
    case ..<150: .ultraLight
    case ..<250: .thin
    case ..<350: .light
    case ..<450: .regular
    case ..<550: .medium
    case ..<650: .semibold
    case ..<750: .bold
    case ..<850: .heavy
    default: .black
    }
  }
}

extension TextRole {
  var ink: String {
    switch self {
    case .title: "text"
    case .heading, .subtitle: "textMuted"
    case .detail: "textDim"
    }
  }
}

extension StackAlign {
  var horizontal: HorizontalAlignment {
    switch self {
    case .start, .stretch: .leading
    case .center: .center
    case .end: .trailing
    }
  }

  var vertical: VerticalAlignment {
    switch self {
    case .start, .stretch: .top
    case .center: .center
    case .end: .bottom
    }
  }
}

extension Justify {
  var horizontal: HorizontalAlignment {
    switch self {
    case .start, .between: .leading
    case .center: .center
    case .end: .trailing
    }
  }

  var vertical: VerticalAlignment {
    switch self {
    case .start, .between: .top
    case .center: .center
    case .end: .bottom
    }
  }
}

extension TextAlign {
  var multiline: TextAlignment {
    switch self {
    case .start: .leading
    case .center: .center
    case .end: .trailing
    }
  }

  var frame: Alignment {
    switch self {
    case .start: .leading
    case .center: .center
    case .end: .trailing
    }
  }
}
