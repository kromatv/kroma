import Foundation

/// Reads a part of a `.kmov`: an MP4, then a box per part (docs/reference/kmov.md).
enum FilmFile {
  private static let partID = Data([
    0x10, 0x29, 0xf5, 0xe2, 0x15, 0xd1, 0x4d, 0x3d, 0x87, 0x8d, 0x67, 0xfe, 0x94, 0xa3, 0xbc, 0x1a,
  ])
  private static let labelAt: UInt64 = 28
  private static let largestPart: UInt64 = 32 * 1024 * 1024

  private struct Label: Decodable {
    let part: String
  }

  private struct Box {
    let start: UInt64
    let size: UInt64
    let isPart: Bool
  }

  static func part(_ name: String, in file: URL) -> Data? {
    guard let handle = try? FileHandle(forReadingFrom: file) else {
      return nil
    }
    defer { try? handle.close() }
    var offset: UInt64 = 0
    while let box = box(at: offset, in: handle) {
      if box.isPart, let data = data(of: box, named: name, in: handle) {
        return data
      }
      offset = box.start + box.size
    }
    return nil
  }

  private static func box(at start: UInt64, in handle: FileHandle) -> Box? {
    guard let head = read(24, at: start, in: handle), head.count >= 8 else {
      return nil
    }
    var size = UInt64(word(head, at: 0))
    if size == 1, head.count >= 16 {
      size = UInt64(word(head, at: 8)) << 32 | UInt64(word(head, at: 12))
    }
    guard size >= 8, size < UInt64.max / 2 else {
      return nil
    }
    let isPart = head.dropFirst(4).prefix(4) == Data("uuid".utf8) && head.dropFirst(8) == partID
    return Box(start: start, size: size, isPart: isPart)
  }

  private static func data(of box: Box, named name: String, in handle: FileHandle) -> Data? {
    guard
      box.size >= labelAt, box.size <= largestPart,
      let bytes = read(Int(box.size), at: box.start, in: handle), bytes.count == Int(box.size)
    else {
      return nil
    }
    let dataAt = Int(labelAt) + Int(word(bytes, at: 24))
    guard
      dataAt <= bytes.count,
      let label = try? JSONDecoder().decode(Label.self, from: bytes[Int(labelAt)..<dataAt]),
      label.part == name
    else {
      return nil
    }
    return bytes.subdata(in: dataAt..<bytes.count)
  }

  private static func read(_ count: Int, at offset: UInt64, in handle: FileHandle) -> Data? {
    guard (try? handle.seek(toOffset: offset)) != nil else {
      return nil
    }
    return (try? handle.read(upToCount: count)).map { Data($0) }
  }

  private static func word(_ bytes: Data, at offset: Int) -> UInt32 {
    bytes.dropFirst(offset).prefix(4).reduce(0) { $0 << 8 | UInt32($1) }
  }
}
