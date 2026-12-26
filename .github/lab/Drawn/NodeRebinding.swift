extension TextNode {
  func with<Other: Equatable & Sendable>(value: Other) -> TextNode<Other> {
    TextNode<Other>(role: role, value: value, color: color, lines: lines, align: align)
  }
}

extension ImageNode {
  func with<Other: Equatable & Sendable>(source: Other) -> ImageNode<Other> {
    ImageNode<Other>(
      source: source, fit: fit, aspect: aspect, width: width, radius: radius, scrim: scrim, grow: grow
    )
  }
}

extension ProgressNode {
  func with<Other: Equatable & Sendable>(value: Other) -> ProgressNode<Other> {
    ProgressNode<Other>(value: value, color: color, track: track)
  }
}
