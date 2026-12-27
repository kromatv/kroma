# Android: how the launch screen leaves

Why the phone app lets its launch screen go before anything of the intro's film
is made ready, and waits until it is gone. Read 2026-12-27.

## Sources

- **AOSP**: branch `android15-release` of `platform/frameworks/base`:
  `services/core/java/com/android/server/wm/ActivityRecord.java`,
  `TaskOrganizerController.java` beside it, `core/java/android/app/ActivityThread.java`, and in
  `libs/WindowManager/Shell`: `SplashScreenExitAnimationUtils.java`,
  `tv/TvStartingWindowTypeAlgorithm.java` and `res/values/dimen.xml`.
- **SRC**: expo-splash-screen 58.0.15, `SplashScreenManager.kt`.
- **EMU**: release builds of both apps on an Android 15 emulator without a
  graphics chip, 2026-12-26 and 2026-12-27.

## Facts

- An app that listens for the end of its launch screen is given a copy of it
  once its window has drawn, as a `SplashScreenView` in the window, and takes
  the copy away itself. `expo-splash-screen` always listens. (AOSP, SRC)
- The app has two seconds to show the copy. After that Android writes
  `Activity transferring splash screen timeout` and takes the launch screen away
  itself. (AOSP)
- Android's own way out moves the window of the app: it starts 20 dp too low and
  slides up while a circle opens over it. Each step is drawn by the system's own
  process, and the end of it puts back the crop of the window, not its place.
  (AOSP)
- So on a device too busy to draw the last steps, the app stays up to 20 dp too
  low until it is closed, on every page, with black above it. The views of the
  app do not know: `uiautomator` still gives them their right places. (EMU)
- A film does both, while it is made ready and while it plays. It holds the main
  thread of the app, which waits for the chip to draw the copy, and it holds the
  system's process during the way out. (EMU)
- Android TV shows no launch screen of its own, so nothing is handed over there.
  (AOSP)

## Launches counted

Release builds, each installed again before its launch. "Late" is a launch in
which the two seconds passed.

| The launch screen goes | Launches | Late | Too low |
| --- | --- | --- | --- |
| when the film begins | 24 | 20 | 2 by 53 px, 3 by 4 to 6 px |
| when the intro covers the app, while the film is made ready | 20 | 4 | 1 by 53 px |
| before the film is made ready | LATER | LATER | LATER |
