# iOS: the pods held at an older version

Why the phone app holds some CocoaPods at a version older than the newest, and
when each hold can go. `clients/mobile/plugins/with-pod-pins.ts` writes them
into the Podfile, because `expo prebuild` generates `clients/mobile/ios` and a
hand edit would not last. Each fact names its source. Read 2026-12-21.

## Sources

- **CAST-5**: googlecast/google-cast-ios-sdk issue 5, "4.8.6 aborts the host app
  when a CFBundleVersion component has more than 6 digits", opened 2026-11-26,
  open with no reply from Google on 2026-12-21,
  <https://github.com/googlecast/google-cast-ios-sdk/issues/5>.
- **CAST-NOTES**: Google Cast release notes, iOS Sender 4.8.4 and 4.8.6,
  <https://developers.google.com/cast/docs/release-notes>.
- **CAST-SPEC**: the `google-cast-sdk` podspecs 4.8.4 and 4.8.6 on the CocoaPods
  CDN, `https://cdn.cocoapods.org/Specs/8/1/2/google-cast-sdk/`.
- **TF**: the TestFlight crash of build 3663470 (iPhone, iOS 27.2.1), read with
  `bun run ci testflight crashes` ([testflight.md](testflight.md)), and the
  release run that built it, which downloaded `GoogleCastSDK-ios-4.8.6`.
- **MMKV**: the MMKV 2.4.1 source, `Core/aes/AESCrypt.cpp`, and the archive that
  failed on the Xcode 26.6 runner image on 2026-07-30.

## Google Cast: 4.8.4

- `react-native-google-cast` depends on the `google-cast-sdk` pod with no
  version, so a fresh install takes the newest one, 4.8.6.
- 4.8.6 reads `CFBundleVersion`, not `CFBundleShortVersionString`, and stops the
  app with an assertion when one of its first three dot-separated parts is
  1,000,000 or more. The check runs once discovery finds a Cast device on the
  network, a few seconds after launch. The reporter says 4.8.4 has no such
  check. (CAST-5)
- Our `CFBundleVersion` is the build number, minutes since 2020-01-01 UTC
  (`packages/ci-tools/src/release/version.ts`), seven digits since November 2021. Build
  3663470 stopped in `+[PHTPhenotypeUtil appVersionAsInteger:...]`, reached from
  `GCKWakeOnLANPhenotypeFlags enableWakeOnLAN` through the SDK's registration
  service. (TF)
- Wake-on-LAN for Cast devices is the one feature 4.8.6 added. It also raised
  the minimum iOS to 16 and is the last release published to CocoaPods; later
  ones ship through Swift Package Manager and direct download. 4.8.4 needs
  iOS 15. (CAST-NOTES, CAST-SPEC)
- 4.8.6 also brings `GTMSessionFetcher` and links `libz`; 4.8.4 needs neither.
  (CAST-SPEC)

A build number with six digits or fewer per part cannot replace the pin:
App Store Connect wants each upload's build number above the last one, and the
last one is already a seven digit number. Drop the pin when a Google release
reads seven digit parts, or when the app no longer installs Cast through
CocoaPods.

## MMKV and MMKVCore: 2.4.0

- `@kesha-antonov/react-native-background-downloader` asks for `MMKV >= 1.2.0`,
  so a fresh install takes the newest MMKV.
- MMKV 2.4.1 added a `secure_wipe()` that calls `memset_s` on Apple. The pod's
  prefix header includes `<string.h>` before the file's own
  `#define __STDC_WANT_LIB_EXT1__ 1`, so the declaration never appears and the
  archive fails on "use of undeclared identifier 'memset_s'". 2.4.0 has no such
  call and builds on the same toolchain. (MMKV)
- MMKV 2.4.0 asks for `MMKVCore ~> 2.4.0`, which still takes the broken 2.4.1
  core, so both pods are held.

Drop both when an MMKV release newer than 2.4.1 fixes the declaration.
