# expo-video on Android: a value set twice

Why our patch of expo-video (`patches/expo-video@58.0.14.patch`) keeps the
player's own answer to a change out of `volume` and `playbackParameters`. Read
2026-12-26.

## Sources

- **SRC**: expo-video 58.0.14, `android/src/main/java/expo/modules/video/player/VideoPlayer.kt`
  and `delegates/IgnoreSameSet.kt`. 59.0.0-canary-20261202212253 has the same code.
- **MEDIA3**: Media3 1.9.1, `ExoPlayerImpl.java`, `setVolume` and
  `setPlaybackParameters`.
- **EMU**: a release build of the phone app on an Android 15 emulator,
  2026-12-26.

## Facts

- Setting `volume` from JavaScript keeps the value at once and queues the change
  of the player on the main thread. The player answers with `onVolumeChanged`,
  and expo-video sets `volume` again from it. (SRC)
- Media3 calls `onVolumeChanged` before `setVolume` returns. (MEDIA3)
- So two values set before the main thread gets to the first one never settle:
  the answer to the first puts it back over the second, which queues it again,
  and so on until the player is released. Each turn sends a `volumeChange` to
  JavaScript. (SRC)
- `playbackRate` is written the same way, with `onPlaybackParametersChanged`. (SRC)
- Two volumes set one after the other sent up to 4,032 events in a second and a
  half, and the first one could win. With the patch they send two, and the last
  one wins. (EMU)
- An event waiting for JavaScript holds a global reference, and Android closes
  an app that holds 51,200 of them. The fade of the opening film got there in
  seconds while JavaScript was busy. (EMU)
