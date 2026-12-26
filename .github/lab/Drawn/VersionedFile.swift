import Foundation

/// The wire format version this interpreter reads.
public let templateVersion = 1

public enum VersionedFileError: Error, Equatable {
  case unknownVersion(Int)
}

/// A file carrying a `version`: one this interpreter does not know is refused
/// before anything else in it is read.
public protocol VersionedFile: Decodable {}

private struct VersionHeader: Decodable {
  let version: Int
}

extension VersionedFile {
  public static func decode(_ json: Data) throws -> Self {
    let decoder = JSONDecoder()
    let version = try decoder.decode(VersionHeader.self, from: json).version
    guard version == templateVersion else {
      throw VersionedFileError.unknownVersion(version)
    }
    return try decoder.decode(Self.self, from: json)
  }
}
