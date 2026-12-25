# The rotation lock of a phone

What an app may know of the "Portrait Orientation Lock" of an iPhone and of
Android's auto-rotate setting, as the phone player relies on it to turn by
itself only where the person lets it. Each fact names its source and how it is
known. Read 2026-12-25.

## Sources

- **DEV**: Apple,
  [`UIDevice.orientation`](https://developer.apple.com/documentation/uikit/uidevice/orientation)
  and
  [`beginGeneratingDeviceOrientationNotifications()`](https://developer.apple.com/documentation/uikit/uidevice/begingeneratingdeviceorientationnotifications()).
- **GEO**: Apple,
  [`UIWindowScene.Geometry.isInterfaceOrientationLocked`](https://developer.apple.com/documentation/uikit/uiwindowscene/geometry/isinterfaceorientationlocked).
- **CAM**: expo-camera's fix for photos taken with the lock on,
  [expo/expo#21956](https://github.com/expo/expo/pull/21956).
- **SO**: the source of expo-screen-orientation 58.0.4,
  `ios/ScreenOrientationRegistry.swift`.
- **SET**: Android,
  [`Settings.System.ACCELEROMETER_ROTATION`](https://developer.android.com/reference/android/provider/Settings.System#ACCELEROMETER_ROTATION).

## iOS

- iOS has no API that says whether the rotation lock is on.
  `isInterfaceOrientationLocked` is the lock an app asks for itself through
  `prefersInterfaceOrientationLocked`. (GEO, documented)
- `UIDevice.orientation` is the physical orientation of the device and may
  differ from the one of the app's interface. It reads `unknown` until
  notifications are on; calls that turn them on nest. (DEV, documented)
- With the rotation lock on, `UIDevice.orientation` is always `portrait`,
  however the phone is held. That is why camera apps read the accelerometer
  instead. (CAM, reported there, not by Apple. Not yet seen on our own phones.)
- `lockAsync` of expo-screen-orientation also writes the side it asks for into
  `UIDevice.orientation`, through its undocumented setter. So the value can be
  the app's own until the phone moves. (SO, read from source)

## Android

- `ACCELEROMETER_ROTATION` is 1 where the screen turns with the phone by
  default, and 0 where it does not unless an app asks for it. Any app reads it
  without a permission. (SET, documented)

## What the code does with it

- The player keeps its screen upright and reads the accelerometer, which knows
  nothing of the lock, to go fullscreen as the phone is turned on its side
  (`clients/mobile/src/player/use-physical-orientation.hook.ts`).
- `clients/mobile/modules/screen-turn` says which side the system would turn
  the screen to: `UIDevice.orientation` on iOS, either side or none by the
  setting on Android.
- A posture counts only where the two agree (`systemTurn` in
  `clients/mobile/src/player/physical-orientation.ts`). The last side they
  agreed on is kept, so a value the app wrote itself does not count for a turn.
- With the lock on, then, the fullscreen button and Back are the only ways in
  and out of fullscreen.
