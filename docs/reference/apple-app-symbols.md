# The names an Apple build leaves out, and where they go

What the iPhone and Apple TV apps ship without, so that they weigh less, and how
to read a crash of a build once the names are gone. Each fact names its source.
Read 2026-12-27.

## Sources

- **IPA**: the `.ipa` of both apps from the Build & Release run at 04d24d3ff.
- **LAB**: both apps archived on a runner with Xcode 27.3, before and after
  `ios-strip-frameworks.sh`: the phone app for a device and a simulator, the TV
  app for a simulator, 2026-12-27.
- **RN**: react-native-tvos 0.88.2-0, `scripts/react-native-xcode.sh`.
- **HERMES**: `hermesc` 260318099.0.5 on the phone app's bundle, with and without
  `-output-source-map`.
- **STRIP**: `strip(1)` of Xcode,
  <https://keith.github.io/xcode-man-pages/strip.1.html>.

## Symbol names in the frameworks

- Xcode strips the binary it links and copies a prebuilt framework as it came.
  React, Hermes and most Expo modules come prebuilt, with the name of every
  private function in their symbol table: 13.3 MB of the phone app, 6.7 MB of the
  TV app. (LAB)
- `strip -x` removes the local symbols and keeps the global ones, which is what
  the loader and the other binaries read. (STRIP) The exports and the UUID of
  every framework are the same before and after, and both apps open. (LAB)
- Ten of the phone app's eighteen frameworks come without a dSYM, React and Hermes
  among them, so Apple never had their names. `dsymutil` makes one from the
  symbol table of the binary, before it is stripped: it holds the 39,346 names of
  React and the 12,669 of Hermes, and `atos` reads them back. (LAB)

`.github/scripts/ios-strip-frameworks.sh` does this to the archive, between
`archive` and `-exportArchive`, and signs the frameworks and the app again. The
dSYMs go to Apple inside the `.ipa`, in a `Symbols` folder that no device
downloads. A quarter of the phone's `.ipa` is that folder already, so the file is
not the size of the app. (IPA)

## Debug information in the JavaScript

- `hermesc -O` writes the line and column of every call into the bytecode,
  3.7 MB for the phone app. With `-output-source-map` it writes them to a file
  beside it, and the bytecode is the same without them. (HERMES)
- React Native's bundle phase passes that flag when `SOURCEMAP_FILE` is set, and
  joins the map with Metro's. (RN) `ios-archive-export-ipa.sh` sets it. Android
  has always been built that way.

## Reading a crash

A Build & Release run keeps `mobile-ios-symbols` and `appletv-symbols` for 90
days: the dSYMs, and `main.jsbundle.map`.

- **A native frame**: `bun run ci testflight crashes` prints what Apple named
  ([testflight.md](testflight.md)). For an address it left bare,
  `atos -arch arm64 -o React.framework.dSYM/Contents/Resources/DWARF/React
  -l <load address> <address>`.
- **A JavaScript frame** now reads `name@1:4821093`, a place in the bytecode.
  `npx metro-symbolicate main.jsbundle.map < stack.txt` turns it into a file and
  a line. Before, it named a line of a bundle nobody had kept.
- **The text of a JavaScript error** is never in Apple's report, which shows
  only `RCTFatal` or `performVoidMethodInvocation` rethrowing it. It is in the
  log of the person's server, on a line that starts with `a client crashed`, if
  they turned on **Send crash reports to your server**: `keepCrashes`
  (`clients/mobile/src/lib/crash/`) writes it on the phone before React Native
  closes the app, and it is sent at the next start.
