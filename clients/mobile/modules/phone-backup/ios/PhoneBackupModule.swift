import ExpoModulesCore

/**
 Leaves files out of the iPhone's backup, as Apple asks for the video an app
 downloads (see docs/reference/ios-backup.md).
 */
public class PhoneBackupModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PhoneBackup")

    AsyncFunction("leaveOut") { (files: [URL]) in
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      for var file in files {
        try? file.setResourceValues(values)
      }
    }
  }
}
