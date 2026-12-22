# Phone: talking and showing faces in a room

What the phone app's call in a watch-together room rests on: the WebRTC
library, how iOS and Android share the sound between the film and the voices,
how a face is recorded and drawn, and what is still to check on a real phone.
The code is in `packages/room-call/src/native/` and, for the native half,
`packages/room-call/{android,ios}/`. Android and Apple televisions run the same code
([tv-call.md](tv-call.md)). Each fact names its source. Read
2026-12-22.

## Sources

- **LK**: `@livekit/react-native-webrtc` 150.1.0, its `src/AudioDeviceModule.ts`,
  `ios/RCTWebRTC/`, `android/src/main/`, podspec and `build.gradle`.
- **RN**: React Native 0.88, `ReactPackageTurboModuleManagerDelegate` and the
  autolinking of `@react-native-community/cli`.
- **POD**: the `LiveKitWebRTC` versions on the CocoaPods CDN. 150.7871.04 is not
  there.
- **SDK**: `webrtc-sdk/webrtc`, branch `m150_release`, as it stood before the
  150.7871.03 build of 2026-10-05: `sdk/objc/api/peerconnection/RTCAudioDeviceModule.h`
  and `modules/audio_device/audio_engine_device.mm`.
- **DUCK**: Apple, `AVAudioVoiceProcessingOtherAudioDuckingConfiguration`,
  <https://developer.apple.com/documentation/avfaudio/avaudiovoiceprocessingotheraudioduckingconfiguration>.
- **MODE**: Apple, `AVAudioSession.Mode.voiceChat`,
  <https://developer.apple.com/documentation/avfaudio/avaudiosession/mode-swift.struct/voicechat>.
- **A2DP**: Apple, `AVAudioSession.CategoryOptions.allowBluetoothA2DP`,
  <https://developer.apple.com/documentation/avfaudio/avaudiosession/categoryoptions-swift.struct/allowbluetootha2dp>.
- **STATS**: W3C, Identifiers for WebRTC's Statistics API, `RTCAudioSourceStats`,
  <https://www.w3.org/TR/webrtc-stats/#dom-rtcaudiosourcestats-audiolevel>.

## The library: `@livekit/react-native-webrtc` 150.1.0

- It is a fork of `react-native-webrtc` on another build of WebRTC. The fork
  gives the app the iOS ducking settings below, which the original does not.
  Its README says it is made to go with LiveKit's own SDK. KROMA uses only the
  standard connection, microphone and statistics, and two iOS calls. (LK)
- Pinned exactly. 150.1.1 and 150.2.0 ask for `LiveKitWebRTC` 150.7871.04, which
  CocoaPods does not have, so the iOS build cannot install them. (LK, POD)
- Its module builds the whole engine as it loads: on Android the constructor
  makes the peer connection factory and a graphics context. `call-on-demand.ts`
  asks for it the first time a call needs it. (LK)
- That is enough on iOS. On Android the library's package is of the older kind,
  whose modules React Native makes as the app launches, called or not. So
  `react-native.config.ts` links `CallEnginePackage` in its place, which makes
  the same module when it is first asked for. (LK, RN)
- It ships no permission. `app.json` asks for the microphone and the camera on
  both systems.
  Its Android manifest declares a screen sharing service that KROMA never
  starts. (LK)
- Its Android library names a generated class, `JniZeroJni`, that it does not
  carry, so a release build stops when R8 shrinks the app. Nothing calls it.
  `patches/@livekit%2Freact-native-webrtc@150.1.0.patch` tells R8 so. A debug
  build never shows this. (LK)

## iOS: the film and the voices

- With the microphone closed, the voices play in the same session as the film:
  category `playback`, mode `moviePlayback`.
- With it open, the category is `playAndRecord` and the mode `voiceChat`, which
  is what takes the film's echo out of the voice. `defaultToSpeaker` keeps the
  film on the speaker instead of the earpiece. (MODE)
- `voiceChat` turns on Bluetooth hands-free by itself, and a headset that has
  both hands-free and A2DP is used hands-free. So AirPods play the film in call
  quality while that person's own microphone is open, and at full quality again
  once it closes. Someone who only listens keeps full quality. (MODE, A2DP)
- While voices are processed, iOS lowers every other sound, the film included.
  Advanced ducking makes it do so only while someone talks. It needs iOS 17.
  (DUCK)
- The library starts at the least ducking, so the app sets no level. If one is
  ever needed, `setDuckingLevel` takes 0 (default), 1 (min), 2 (mid) or 3 (max).
  Its comment says 0 to 100, but the native side has no case for any other
  number. (LK, SDK)
- `AudioDeviceModule` throws on Android, except the session settings, which do
  nothing there. (LK)

KROMA also lowers the film itself while someone else talks, on every system, so
a phone that only listens hears the voices over the film.

## Beside a television

A phone that steers a television in a room opens the call too, and connects to
nobody until its microphone is on. The television plays the voices meanwhile.
Once it is on, the voices play on the phone and the television goes silent
(PLAY-166): the system takes out of the microphone only the sound this phone
plays, so a voice from the television would go back to whoever said it. The
phone asks for no faces there, so a camera is sent once per home.

A set that cannot play voices, which its report says with `voices`, leaves them
to the phone all along (PLAY-167).

The film still plays on the television. What the microphone hears of it is left
to the system's noise reduction.

## The talking ring

The library has no way to measure sound in JavaScript. The level is the
`audioLevel` of the `media-source` statistic, from 0 to 1, on the sender of a
connection that carries the voice. With nobody to send to there is nothing to
read, and nobody to show the ring to. (LK, STATS)

## Faces

- The front camera records 640 by 480 at 30 frames a second. The library takes
  plain numbers, not the ranges a browser does. (LK)
- An iPhone names H.264 first in its answer, because it makes H.264 in a chip of
  its own and every other format on the processor. An Android phone keeps the
  order it is offered: how good its H.264 chip is differs from one maker to
  another.
- On iOS the library draws a face in a view like any other, and a round box cuts
  it round. On Android its view is a `SurfaceView`, a window behind the app's
  that no box can cut, so `FaceView` draws the same track in a `TextureView`.
  (LK)
- Both systems stop the camera of an app that is not on screen, and the others
  would see a frozen face. The player turns the camera off as the person leaves
  the app and on again when they come back. An iPad that allows two apps at once
  keeps it on beside the other one.

## Keys

Both engines are told to offer X25519 and ML-KEM-768 together
(`WebRTC-EnableDtlsPqc`), before anything starts them: `KMCallEngine` on iOS,
`CallEnginePackage` on Android. See
[`docs/cryptography.md`](../cryptography.md#voices-and-faces).

## To check on a real phone

- Android: the echo of the film through the speaker. The library uses the
  phone's own echo canceller where it has one, which differs from one maker to
  another, and the app does not switch the phone to its call mode.
- iPhone with AirPods: how the film sounds while the microphone is open.
- iPhone: that the film keeps playing while the microphone opens and closes.
- Android: that a face is round, and that the film stays smooth with four of them.
- iPhone: how warm the phone gets with the camera on for a whole film.
