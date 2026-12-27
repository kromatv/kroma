# What the iPhone app weighs

What the phone app is made of on an iPhone, what was left out of it on purpose,
and how to measure it again. Each fact names its source. Read 2026-12-27.

## Sources

- **IPA**: the `kroma-mobile-ipa` artifact of the Build & Release run at
  04d24d3ff, unzipped.
- **BUNDLE**: `main.jsbundle` made as Xcode makes it, `expo export:embed
  --platform ios --dev false --minify false`, then `hermesc -O`.
- **LAB**: the app archived for a device on a runner with Xcode 27.3, signed ad
  hoc, 2026-12-27.
- **CAMERA**: expo-camera 58.0.15, `ios/Current/BarcodeScanner.swift`,
  `ios/ExpoCameraBarcodeScanning.podspec`, `android/build.gradle` and
  `CHANGELOG.md` (#49692, #44766).
- **METRO**: metro-resolver 0.87.1, `src/resolve.js` and `src/PackageResolve.js`.

## Where the weight is

- 84.0 MB installed, 30.1 MB compressed: the embedded frameworks 46.2 MB, the
  JavaScript 20.5 MB, the app's own binary 13.3 MB, its assets 1.6 MB. (IPA)
- 62.9 MB installed, 25.2 MB compressed, once what this page and
  [apple-app-symbols.md](apple-app-symbols.md) name was left out. (LAB)
- The `.ipa` is 41.4 MB, because it also carries 11.0 MB of symbols that Apple
  keeps and no phone downloads. (IPA)
- The largest framework is LiveKitWebRTC, 12.5 MB, the voices and faces of Watch
  Together. (IPA)
- A native bundle is one file, so every language is in it: the eight that are
  neither English nor French take 1.7 MB. (BUNDLE)

## What the phone app leaves out

- **The workbench.** A route of the app reached every story and demo of the kit,
  so they shipped with it: 1.6 MB. `apps/kit` is the workbench on a phone.
  (BUNDLE)
- **A second zod.** `zod/mini` holds a `package.json` of its own with no
  `exports`, and Metro reads the closest one, so it took its CommonJS build and
  every file of zod twice: 0.3 MB. `clients/expo-build/metro-workspace.ts` sends
  the name to the build the rest of the app uses. (METRO, BUNDLE)
- **ZXing.** On iOS, expo-camera reads QR codes with AVFoundation, and brings
  ZXing for PDF417, Code 39 and Codabar alone, 1.7 MB. The app reads QR codes
  only. `clients/mobile/plugins/with-qr-only-scanner.ts` turns it off for iOS:
  the option of expo-camera's own plugin turns off Android's scanner too, which
  is the one that reads QR codes there. (CAMERA, IPA)

## Measuring it again

`bun run build:mobile` bundles the app for both systems and refuses a bundle over
the size its `bundle:check` script names. To see which package grew, run
`clients/expo-build/atlas-report.ts` on the export.
