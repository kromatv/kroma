# iOS: the files listed in iPhone Storage

How Settings ▸ General ▸ iPhone Storage lists an app's files one by one, and what
each of the app's folders is for. The phone app lists its downloads this way
(`clients/mobile/src/lib/phone-folders.ts`). Each fact names its source. Read
2026-12-27.

## Sources

- **TALK**: Apple, Tech Talk 204, "iOS Storage Best Practices",
  <https://developer.apple.com/videos/play/tech-talks/204/>.
- **SHARE**: Apple, `UIFileSharingEnabled`,
  <https://developer.apple.com/documentation/bundleresources/information-property-list/uifilesharingenabled>.
- **INPLACE**: Apple, `LSSupportsOpeningDocumentsInPlace`,
  <https://developer.apple.com/documentation/bundleresources/information-property-list/lssupportsopeningdocumentsinplace>.
- **FSPG**: Apple, File System Programming Guide, "File System Basics",
  <https://developer.apple.com/library/archive/documentation/FileManagement/Conceptual/FileSystemProgrammingGuide/FileSystemOverview/FileSystemOverview.html>.
- **MMKV**: the MMKV 2.4.0 source, `initializeMMKV:`.

## One row per file

- An app that shares its Documents folder has its files listed in the Storage
  settings, where "people will see their files [...] and can individually remove
  items". The same files show in the Files app, under On My iPhone. (TALK)
- Two keys of `Info.plist` share the folder: `UIFileSharingEnabled`, false when
  absent, and `LSSupportsOpeningDocumentsInPlace`. (TALK, SHARE, INPLACE)
- The whole folder is shared, not a part of it: "the only things that should be
  going into the Documents directory are files that will make sense to people
  using your app". (TALK)
- The videos listed are `.kmov` files: see [`kmov.md`](kmov.md).
- Apple names no way to give a row a picture or a title of its own. A row is a
  file, so its name is the file's. The rows with a poster are another mechanism:
  see [`mobile-offline-system-storage.md`](../architecture/mobile-offline-system-storage.md).

## Where the rest goes

- `Library/Application Support` holds what the app keeps for itself and the
  person should not see. It counts in the app's Documents & Data. (TALK)
- `Library/Caches` and `tmp` count in neither, are not backed up, and the system
  may empty them. (TALK)
- Documents and Application Support are both in the iPhone's backup. A video or
  audio file the app downloaded should be left out of it (FSPG), and the app does:
  see [`ios-backup.md`](ios-backup.md).
- MMKV keeps its files in `Documents/mmkv` unless it is given a folder. (MMKV)
  Our patch of `@kesha-antonov/react-native-background-downloader`, the one
  package that uses it, gives it `Library/Application Support/mmkv` and moves
  what is in the old one.
