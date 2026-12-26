import SwiftUI
import UIKit

struct MarkView: View {
  private static let assetName = "KromaMark"
  private static let hasAsset = UIImage(named: assetName) != nil
  private static let fallbackCornerRatio = 0.22

  let size: Double
  let tint: Color

  var body: some View {
    mark.frame(width: size, height: size)
  }

  @ViewBuilder private var mark: some View {
    if Self.hasAsset {
      Image(Self.assetName).resizable().scaledToFit()
    } else {
      RoundedRectangle(cornerRadius: size * Self.fallbackCornerRatio, style: .continuous).fill(tint)
    }
  }
}
