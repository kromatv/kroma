# Links that open the app, iOS and Android

What iOS and Android do with a web link an installed app can open, as
`clients/mobile` claims them for `open.kroma.tv` and `apps/open` serves the other
half. Each fact names its source and how it is known. Read 2026-12-27.

## Both

- An app opens a web address only on a domain it named in its build, and only
  when that domain serves a file that names the app back. A server's own domain
  can never be one: nobody knows it when the app is built.
- A link to `open.kroma.tv` carries the server's page after the `#`, packed or
  written out (`apps/open/README.md`), and both systems hand the whole address to
  the app, `#` included.

## iPhone and iPad

Sources: [TN3155, Debugging universal links](https://developer.apple.com/documentation/technotes/tn3155-debugging-universal-links),
[Supporting associated domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains),
[Allowing apps and websites to link to your content](https://developer.apple.com/documentation/xcode/allowing-apps-and-websites-to-link-to-your-content),
and Expo's `ios/Expo/ExpoAppSceneDelegate.swift` (expo 58.1.4) and
`ios/LinkingAppDelegateSubscriber.swift` (expo-linking 58.0.17). Documented, and
read from source.

- The app needs the Associated Domains capability on its App ID and the
  `applinks:` entitlement. Enabling the capability makes every profile of that
  App ID invalid: `.github/scripts/asc-mint-profiles.py` enables it before it
  mints.
- A phone reads `apple-app-site-association` from Apple's own servers when the
  app is installed, then about once a week. Those servers fetch it from the site
  within a day, need it without a redirect, and cannot be told to fetch it again.
- A tap on a link to the domain the reader is already on stays in Safari. A tap
  on one to another domain opens the app, so a server's page can lead to the app
  with a plain link to `open.kroma.tv`.
- A link that starts the app arrives in the scene's `connectionOptions`, one on a
  running app in `scene(_:continue:)`. Expo forwards both to `expo-linking`.
- `expo-linking` goes on naming the last link after it was followed, so a router
  mounted a second time asks for it again.

## Android

Source: [Verify Android App Links](https://developer.android.com/training/app-links/verify-applinks).
Documented. Not yet seen on a device.

- With `android:autoVerify`, the phone reads `assetlinks.json` when the app is
  installed. The file must hold the fingerprint of the key the installed app is
  signed with, which for an app from Google Play is Google's.
- From Android 15 the phone reads it again from time to time, and a change can
  take seven days to reach it. Up to Android 14 it reads it only when the app is
  installed or updated.
- `adb shell pm get-app-links tv.kroma.app` says whether the domain is `verified`.

## What the router does with one

Source: `build/link/linking.js` and `build/getLinkingConfig.js` (expo-router
58.1.1). Read from source.

- `src/app/+native-intent.ts` is given every link, the one that starts the app
  included, before the router reads a path from it. What it answers is opened,
  `null` leaves a running app where it is, and an error thrown there can end the app.
- Without it, the path of any link of the domain or the scheme picks a screen of
  the app, whoever wrote the link. A screen that calls a server named in its
  address must ask first.
