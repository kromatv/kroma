import ExpoModulesCore

/**
 The `.kmov` a downloaded film is kept in (see docs/reference/kmov.md): the name
 the player opens one by, and the cut that takes away a part written halfway.
 */
public class FilmFileModule: Module {
  private let names = FileManager.default.temporaryDirectory
    .appendingPathComponent("film-file", isDirectory: true)

  public func definition() -> ModuleDefinition {
    Name("FilmFile")

    OnCreate {
      try? FileManager.default.removeItem(at: self.names)
    }

    Function("video") { (file: URL) -> String in
      guard file.pathExtension.lowercased() == "kmov", let video = self.named(file) else {
        return file.absoluteString
      }
      return video.absoluteString
    }

    Function("forget") { (file: URL) in
      try? FileManager.default.removeItem(at: self.nameFor(file))
    }

    AsyncFunction("cut") { (file: URL, length: Double) in
      let handle = try FileHandle(forWritingTo: file)
      defer { try? handle.close() }
      try handle.truncate(atOffset: UInt64(length))
    }
  }

  private func nameFor(_ file: URL) -> URL {
    names.appendingPathComponent(file.deletingPathExtension().lastPathComponent)
      .appendingPathExtension("mp4")
  }

  private func named(_ file: URL) -> URL? {
    let video = nameFor(file)
    if let number = fileNumber(file), number == fileNumber(video) {
      return video
    }
    try? FileManager.default.removeItem(at: names)
    do {
      try FileManager.default.createDirectory(at: names, withIntermediateDirectories: true)
      try FileManager.default.linkItem(at: file, to: video)
      return video
    } catch {
      return nil
    }
  }

  private func fileNumber(_ file: URL) -> NSNumber? {
    let attributes = try? FileManager.default.attributesOfItem(atPath: file.path)
    return attributes?[.systemFileNumber] as? NSNumber
  }
}
