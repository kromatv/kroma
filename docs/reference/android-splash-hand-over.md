# Android: how the launch screen leaves

Why the phone app hides its launch screen as soon as the intro covers it, and
not once the film plays. Read 2026-12-27.

## Sources

- **AOSP**: branch `android15-release` of `platform/frameworks/base`:
  `services/core/java/com/android/server/wm/ActivityRecord.java`,
  `TaskOrganizerController.java` beside it, and
  `libs/WindowManager/Shell/src/com/android/wm/shell/startingsurface/SplashScreenExitAnimationUtils.java`
  with `libs/WindowManager/Shell/res/values/dimen.xml`.
- **SRC**: expo-splash-screen 58.0.15, `SplashScreenManager.kt`.
- **EMU**: release builds of both apps on an Android 15 emulator without a
  graphics chip, 2026-12-26 and 2026-12-27.

## Facts

- An app that listens for the end of its launch screen is given a copy of it
  once its window has drawn, and takes the copy away itself.
  `expo-splash-screen` always listens. (AOSP, SRC)
- The app has two seconds to take the copy. After that Android writes
  `Activity transferring splash screen timeout` and takes the launch screen away
  itself. (AOSP)
- Android's own way out moves the window of the app: it starts 20 dp too low and
  slides up while a circle opens over it. Each step is drawn by the system's own
  process, and the end of it puts back the crop of the window, not its place.
  (AOSP)
- So on a device too busy to draw the last steps, the app stays up to 20 dp too
  low until it is closed, on every page, with black above it. The views of the
  app do not know: `uiautomator` still gives them their right places. (EMU)
- A film that keeps the graphics chip busy from the first picture of the app
  does both: it holds the main thread of the app for longer than two seconds,
  and the system's process while it plays the way out. (EMU)
- The intro is black until its film begins, like the launch screen, so the
  launch screen goes as soon as the intro covers the app. The app takes the copy
  while the film is still being made ready.
