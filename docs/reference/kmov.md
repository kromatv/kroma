# The `.kmov` file: a downloaded film with what goes with it

The file the iPhone app keeps each download in, and the facts about iOS it rests
on. Code: `clients/mobile/src/lib/downloads/kmov/` writes it, and
`clients/mobile/modules/film-file/` lets the player open it. Facts read or
measured 2026-12-27.

## Sources

- **ISO**: ISO/IEC 14496-12, the ISO base media file format, `uuid` boxes and
  "Boxes with an unrecognized type shall be ignored and skipped" (clause 4.2).
- **UTI**: Apple, "Defining file and data types for your app",
  <https://developer.apple.com/documentation/uniformtypeidentifiers/defining-file-and-data-types-for-your-app>.
- **THUMB**: Apple, "Providing thumbnails of your custom file types",
  <https://developer.apple.com/documentation/quicklookthumbnailing/providing-thumbnails-of-your-custom-file-types>.
- **LAB**: our own runs on an iOS 27.2 simulator and on macOS, with films of two
  hours and 3.2 GB.

## The format

A `.kmov` is the MP4 as it was downloaded, byte for byte, then one box per part.
Renamed to `.mp4`, it plays anywhere: a reader steps over boxes it does not know.
(ISO)

| Bytes | What |
| --- | --- |
| 4 | the size of the box, big-endian |
| 4 | `uuid` |
| 16 | `1029f5e2-15d1-4d3d-878d-67fe94a3bc1a` |
| 4 | the size of the label, big-endian |
| label | JSON in UTF-8: `part`, and what a reader needs to know of the part |
| the rest | the part |

| `part` | The rest of the label | The part |
| --- | --- | --- |
| `title` | | the title as the server describes it, JSON |
| `poster` | | the picture of the poster |
| `subtitles <n>` | `track`: language, title, forced | WebVTT |
| `storyboard` | `manifest`: the grid of the pictures | the pictures of the scrub bar, one image |

A part that comes later goes after the others, so nothing already written ever
changes. The file names no server and no account.

## Writing one without losing anything

- The film's bytes are never rewritten. The phone knows how many there are from
  the end of the download, and writes only after them.
- A part cut short, because the app was stopped, is the last one and longer than
  what is left of the file. The next launch cuts the file there and goes on.
- When the bytes after the film are not a part, the file is not what the phone
  thinks and is left alone.
- A video an earlier build kept as an MP4 is renamed. The new name and the old
  one are in the list of downloads before the file moves, so a launch cut short
  in between finds it by either.

## Playing one

- AVFoundation goes by the extension of a file and refuses this one
  (`AVErrorFileFormatNotRecognized`, -11828). (LAB)
- So the player is given a second name of the same file, a hard link in the app's
  temporary folder that ends in `.mp4`. Nothing is copied, and AirPlay sees the MP4
  it always saw.
- A deleted film keeps its room as long as it has another name. The app takes the
  name back when the download is deleted, when another film is played and at each
  start.
- With the parts at its end, a film opens, plays, seeks to its last minute and
  lists its subtitles as the MP4 does, in the same time. (LAB)
- `AVURLAssetOverrideMIMETypeKey` also makes AVFoundation open a `.kmov`. It needs
  iOS 17, and nothing says what AirPlay does with it. (LAB)

## In Files

- The app exports the type `tv.kroma.kmov` and says it is the owner of its files,
  so that Files opens them in KROMA. (UTI)
- The Thumbnail Extension `KromaFilmPosters`
  (`clients/mobile/plugins/with-film-posters.ts`) draws the poster the file holds:
  "the iOS Files app and Finder on macOS display thumbnails for your custom file
  types when the user installs your app". (THUMB)
- iOS hands the app the address of the file. The app looks for the download with
  that name, plays it when it is the signed-in profile's, and opens the title's
  page when it is another's.
