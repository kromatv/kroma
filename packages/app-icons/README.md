# @kromatv/app-icons

The icons a person can give KROMA in its settings, on an iPhone, an iPad, an
Apple TV, an Android phone or tablet, and an Android TV. The first one,
`original`, is the icon the app is installed with.

- `src/icons.ts` is the list, in the order it is offered.
- `art/<icon>/` holds the pictures of one icon, a set per system.
- `plugin/` is the Expo config plugin that puts them in the native project.
- `ios/` and `android/` are the native module that reads the icon the app shows
  and changes it.
- `src/app-icon-picker.component.tsx` is what the settings show.

Samsung and LG televisions, browsers and the desktop app take one icon, the one
they were installed with.

## Using it in an app

```json
["@kromatv/app-icons/plugin", { "formFactor": "mobile" }]
```

`formFactor` is `mobile` or `tv`. Put the plugin first in `plugins`: the last to
change a project is the first in the list, and on an Apple TV this one has to
change the project after `@react-native-tvos/config-tv`.

```tsx
import { AppIconPicker, canChangeAppIcon } from '@kromatv/app-icons';
import { SQUARE_PICTURES } from '@kromatv/app-icons/square';

{canChangeAppIcon ? <AppIconPicker pictures={SQUARE_PICTURES} aspect={1} /> : null}
```

A television takes `WIDE_PICTURES`, from `@kromatv/app-icons/wide`. The two are
apart so that an app carries only the pictures it shows.

## How each system changes an icon

| System | What the plugin adds | What the module does |
| --- | --- | --- |
| iPhone, iPad | one icon set per icon, and their names in the build setting `ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES` | `setAlternateIconName`. iOS tells the person that the icon changed |
| Apple TV | one image stack per icon, and their names in `CFBundleIcons.CFBundleAlternateIcons`, a list there and not a dictionary | the same call |
| Android | one launcher entry (`activity-alias`) per icon, all off but the first | turns the entry chosen on, then the others off |

Only `original` is an Icon Composer file, `original.icon`. Xcode keeps such a
file six times at 1024 x 1024 for the versions of iOS before 26: 5 to 7 MB an
icon, against 0.3 MB for a set of two sizes. An iPhone draws an icon at 204
pixels at most. Save the pictures with a palette of 256 colours, which takes
a third of the room.

On Android, the entry of the first icon keeps the name `.MainActivity` and the
activity itself becomes `.AppActivity`. Launchers know an app by the name of its
entry, so an update leaves the icon where the person had put it. Some launchers
move the icon when it changes to another entry.

Android closes an app that was opened from an entry when that entry is turned
off. So the module first opens the app again from the new entry: the activity is
`singleTask`, so it stays as it is, and `relinquishTaskIdentity` lets Android
remember the new entry in place of the first. Android also removes the shortcuts
of an entry that is turned off, so the module moves them to the new one.

Android TV's launcher keeps the banners it has drawn. So it shows the new one
only after the television restarts, and the settings say so there.

The module looks at the entries again after each update of the app. When the
icon chosen is gone from the new version, it turns the first one back on: an app
with no entry on could not be opened.

## Adding an icon

1. Draw it, with something of KROMA's in it: the wheel, the light, a Kromie or
   the name. The wheel has one size on every icon: 60 % of the width of a square,
   50 % of an Android layer, 14.5 % of an Apple TV layer and 16.5 % of an Android
   TV banner.
2. Put its files in `art/<icon>/`:

   | File | Size | For |
   | --- | --- | --- |
   | `ios@3x.png`, `ios@2x.png` | 228 x 228, 167 x 167 | iPhone, iPad |
   | `ios-tinted@3x.png`, `ios-tinted@2x.png` | the same, in greys | the clear and the tinted icons of iOS |
   | `ios-dark@3x.png`, `ios-dark@2x.png` | the same | dark icons, for an icon that changes there |
   | `android-foreground.webp`, `android-background.webp`, `android-monochrome.webp` | 432 x 432 | Android's adaptive icon, and the one-colour version of themed icons |
   | `android-flat.webp` | 192 x 192 | launchers with no adaptive icons |
   | `tv-front.png`, `tv-back.png`, and the same `@2x` | 400 x 240, 800 x 480 | the two layers of an Apple TV icon |
   | `tv-banner.webp` | 640 x 360 | Android TV |
   | `square.webp`, `wide.webp` | 264 x 264, 480 x 288 | the settings |

   Do not call it what an icon of the kit is called, such as `stars`: a build
   keeps the drawing of each one the source names, and the web client is near the
   limit of its first script.
3. Add it to `src/icons.ts`, `src/square-pictures.ts` and
   `src/wide-pictures.ts`, and its name to `appIcon.json` in
   `packages/core/src/locales/fr` and `en`.
4. `bun run test packages/app-icons` says which file is missing.
