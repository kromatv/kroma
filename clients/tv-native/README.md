# tv-native

The Apple TV / Android TV / Samsung Tizen / LG webOS shell. It is platform glue: the
10-foot experience itself lives in [`@kromatv/tv`](../../packages/tv).

Every TV comes from one dependency,
[`@kromatv/react-native-tv`](https://github.com/kromatv/react-native-tv/tree/main/packages/react-native-tv),
and one entry in `app.json`, its config plugin. The package brings the Samsung
and LG packages and `@react-native-tvos/config-tv`, so `package.json` lists
none of them. The entry hands `config-tv` the `tvos` block for Apple TV and
Android TV, gives each TV platform the shared props and its own block (`tizen`,
`webos`), and teaches Metro their platforms, so `metro.config.ts` names no TV.

That dependency is the `canary` dist-tag: every push to the react-native-tv
repository's `main` publishes one, so a fix there reaches KROMA without waiting
for a release. `bun.lock` holds the canary it last resolved; from this
directory, `bun update @kromatv/react-native-tv` takes the newest.

What only one platform has is imported under its name, as in
`@kromatv/react-native-tv/tizen/preview`, and a platform's own command line is
`rn-tv <platform>`: `bunx rn-tv tizen doctor`.

The same package adds `run:tizen` and `run:webos` to Expo CLI, through the
patch in `patches/@expo%2Fcli@<version>.patch`. After an Expo upgrade that
changes `@expo/cli`, run `bunx rn-tv expo-patch` here and commit what it names.

## Samsung Tizen

Tizen runs this same app through
[`@kromatv/react-native-tizen`](https://github.com/kromatv/react-native-tv/tree/main/packages/react-native-tizen),
which reads the shared props and the `tizen` block in `app.json`. From this
directory:

```bash
bunx expo start                                 # then t, or shift+t to pick a TV
bunx expo run:tizen --device <tv-ip>            # a TV in Developer Mode
bun run simulate:tizen                             # the simulator, signed in to the demo
bunx rn-tv tizen package                           # tizen/bin/Release/tizen80/<id>-<version>.tpk
```

Use `bunx`, not `npx`: npm resolves `rn-tv` from the workspace root, where
bun does not link it.

A local module carries its Tizen implementation in its own `tizen/` folder and
its LG one in `webos/`, declared in its `expo-module.config.json`, over the C++
they share in `common/`; `server-discovery` is one.

Voice search on Tizen is `expo-speech-recognition`, which react-native-tizen
implements on the TV's speech engine, with the Smart Remote's mic button held
through `MicButton` (`src/lib/voice-search.hook.tizen.tsx`). Hold the button
anywhere in the app: search opens listening, and letting go searches what was
heard. The package is left out of autolinking on Android and Apple, where the
local `voice-search` module and Siri do the same job.

## LG webOS

webOS runs this same app through
[`@kromatv/react-native-webos`](https://github.com/kromatv/react-native-tv/tree/main/packages/react-native-webos),
which reads the shared props and the `webos` block in `app.json`. From this
directory:

```bash
bunx expo run:webos --device <tv-ip>            # a TV in Developer Mode
bun run simulate:webos                             # the simulator, signed in to the demo
bunx rn-tv webos package                           # webos/<id>_<version>_arm.ipk
```

`server-discovery` finds the servers of the network on an LG set and on Linux.
The other local modules have no webOS implementation yet.

## Release builds

Every push to `main` builds both TV packages here, in the `tizen-native` and
`webos-native` jobs of `.github/workflows/_release-tv.yml`, on a stock Ubuntu
runner:

| Package | Command | Release file | Runs on |
| --- | --- | --- | --- |
| Samsung | `bunx rn-tv tizen package --arch armv7l --platform 6.0` | `KROMA-tizen-<v>.tpk` | Tizen 6.0 (2021) and later |
| LG | `bunx rn-tv webos package` | `KROMA-webos-<v>.ipk` | webOS 4 (2018) and later |

`KROMA_VERSION` is the release triplet, so both manifests carry a plain
`x.y.z`. Neither job installs Tizen Studio or an LG tool. The Samsung build
reads two Tizen packages, the IoT Headed 6.0 armv7 rootstrap and the GCC 14.2
runtime, fetched by checksum and unpacked into `$TIZEN_SDK_DIR`. It signs with
a self-signed author certificate made for the run: a retail set takes only
Samsung's certificates for itself, so `@kromatv/installer` signs the package
again for each TV.

Samsung's sets before 2021 refuse a native library, so they keep the web app
of [`clients/tizen`](../tizen). The installer sends them the `.wgt` by itself.

## Steam Deck

The same runtime, built for a Linux computer, reads the `linux` block in
`app.json`. On an x86-64 Linux computer with the packages
`scripts/install-tools.sh linux` installs:

```bash
bunx rn-tv linux package                           # linux/release/KROMA-<v>-x86_64.AppImage
```

`steamdeck.yml` builds it on every push to `main` that touches this app and
publishes it on the rolling release `steamdeck-latest`. A release carries it too,
with a `.deb` around the same file (`scripts/linux/package-deb.sh`). How to install it: [`docs/setup/steam-deck.md`](../../docs/setup/steam-deck.md).

## Windows

The same runtime again, built for a Windows computer, in a window of its own. It
reads the `windows` block in `app.json`. On an x86-64 Linux computer with the
packages `scripts/install-tools.sh windows` installs:

```bash
bunx rn-tv windows package                         # windows/release/KROMA-<v>-x64-setup.exe
```

`windows.yml` builds it on the same pushes as the Steam Deck's, signs it and
publishes it on the rolling release `windows-latest`. Its installer takes the place
of the KROMA for desktop that 0.1.41 and earlier installed.

## Mac

The same runtime once more, drawn through Metal, for a Mac with Apple silicon. It
reads the `macos` block in `app.json`. On such a Mac, with Xcode's command line
tools and the packages `scripts/install-tools.sh macos` installs:

```bash
bunx rn-tv macos package                           # macos/release/KROMA.app and KROMA-<v>-arm64.dmg
```

`macos.yml` builds it on the same pushes, signs it and publishes it on the rolling
release `macos-latest`. Its bundle identifier is the one KROMA for desktop had up to
0.1.41, whose place it takes in Applications.

## Updates on a computer

A build takes its updates from the channel `KROMA_DESKTOP_FEED` names, `stable` or
`canary`, for as long as it is installed (`desktop-updates.ts`). A build made with
no channel, yours included, never updates itself.

## Testing the voice and launcher doors

Siri does not exist in the tvOS simulator, so `kroma://search?q=...` is the only
way to exercise the search path (native bridge -> `requestSearch` -> the search
screen) anywhere but on a real Apple TV with a real remote:

```bash
xcrun simctl openurl <udid> 'kroma://search?q=blade%20runner'
```

Launcher tiles arrive the same way, on `kroma://item/<id>` for a movie and
`kroma://show/<id>` for an episode:

```bash
xcrun simctl openurl <udid> 'kroma://item/<id>'
```

Both doors have to work cold and warm: a tile or phrase that launched the app is
waiting in `getInitialURL`, and one used while it was already open arrives as a
`url` event.
