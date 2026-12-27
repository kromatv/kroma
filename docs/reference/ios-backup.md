# iOS: what goes into the iPhone's backup

Which of the app's files a backup to iCloud or to a computer holds, and how a
file is left out. The phone app leaves its downloads out with
`clients/mobile/modules/phone-backup`. Each fact names its source. Read
2026-12-27.

## Sources

- **FSPG**: Apple, File System Programming Guide, "File System Basics",
  <https://developer.apple.com/library/archive/documentation/FileManagement/Conceptual/FileSystemProgrammingGuide/FileSystemOverview/FileSystemOverview.html>.
- **KEY**: Apple, `URLResourceValues.isExcludedFromBackup`,
  <https://developer.apple.com/documentation/foundation/urlresourcevalues/isexcludedfrombackup>.
- **GUIDE**: Apple, "Optimizing your app's data for iCloud Backup",
  <https://developer.apple.com/documentation/foundation/optimizing-your-app-s-data-for-icloud-backup>.
- **LAB**: a simulator of iOS 27.2, its files read from the Mac, 2026-12-27.

## Facts

- `Documents` and `Library/Application Support` are in the backup.
  `Library/Caches` and `tmp` are not, but the system may empty them. (FSPG)
- "Any file that can be re-created or downloaded must be excluded from the
  backup. This is particularly important for large media files. If your
  application downloads video or audio files, make sure they are not included in
  the backup." (FSPG)
- `isExcludedFromBackup` on a file or a folder tells the system that it may
  leave it out. It is guidance, not a guarantee. (KEY, GUIDE)
- "Because certain file operations can reset resource values, make sure you set
  an excluded file's resource values each time you save it." (GUIDE) So the app
  marks every download again each time its list is read or changes.
- The mark is the extended attribute `com.apple.metadata:com_apple_backup_excludeItem`
  on the file. An update of the app that keeps its data keeps the mark. (LAB)
- On a simulator, read that attribute (`xattr <file>`). `isExcludedFromBackup`
  read from the Mac is true for every file there, marked or not. (LAB)
