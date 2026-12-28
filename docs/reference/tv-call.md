# Television: hearing and seeing the others in a room

Which televisions can carry a watch-together room's voices and faces, how the
player lowers the film under a voice on each engine, and what is still to check
on a real set. A television only listens (PLAY-153 in
`docs/spec/playback/together.md`): it opens no microphone and no camera. The
connections are in `packages/room-call/`, `src/browser/` for a set that runs a
web engine and `src/native/` for Android TV and Apple TV, the player's side in
`packages/tv/src/features/playback/room/`. Read 2026-12-22. **D** documented,
**S** read in source, **F** said by the vendor's staff on its forum, **I**
inferred, the reason given. Nothing here was measured on a television.

## Which sets have WebRTC

| Set | WebRTC | Known |
| --- | --- | --- |
| Tizen 5.5 to 10.0 | yes | D [Samsung](https://developer.samsung.com/smarttv/develop/specifications/web-engine-specifications.html) |
| Tizen 5.0 | partly | D [Samsung] |
| Tizen 4.0 and older | no | D [Samsung] |
| webOS | "only available on contracted partner apps" | F [LG](https://forum.webostv.developer.lge.com/t/inquiry-regarding-webrtc-support-on-webos-tv/28059) |
| Android TV | yes, in the app: `@livekit/react-native-webrtc`, as on a phone ([phone-call.md](phone-call.md)) | S |
| Apple TV | yes, in the app, from tvOS 17: the same library, patched | S |

The library's podspec names tvOS 16, but its engine's (`LiveKitWebRTC`
150.7871.03) names tvOS 17, so tvOS 17 is the app's floor: `tvosDeploymentTarget`
in `clients/tv-native/app.json`, which `plugins/with-tvos-floor.ts` also gives
the Podfile. Every Apple TV that runs tvOS 16 runs it
([osxdaily](https://osxdaily.com/2023/09/18/tvos-17-for-apple-tv-released-download-now/)).
S.

The library as published does not compile for tvOS, and
`patches/@livekit%2Freact-native-webrtc@150.1.0.patch` leaves three things
out there:

- `AudioDeviceModuleObserver.m` reads
  `AVAudioSessionCategoryOptionDefaultToSpeaker`, which tvOS does not have
  (D [Apple](https://developer.apple.com/documentation/avfaudio/avaudiosession/categoryoptions-swift.struct/defaulttospeaker),
  and [Chromium's fix for the same](https://groups.google.com/a/chromium.org/g/feature-media-reviews/c/KF0kp4dnKxw)).
- `PIPController.m` is written on
  `AVPictureInPictureVideoCallViewController`, which tvOS does not have either
  (D [Apple](https://developer.apple.com/documentation/avkit/avpictureinpicturevideocallviewcontroller)).
  No face here asks for picture in picture.
- `WebRTCModule+RTCMediaStream.m` puts its video effects on the camera's
  `VideoCaptureController`, whose header the library leaves empty for tvOS.
  A television sends no picture.

`Apple TV compile` in [`docs/ci.md`](../ci.md) builds the app with all three.

The engine names the camera's classes all the same, so Apple wants the app to
say why (`NSCameraUsageDescription` in `clients/tv-native/app.json`), even
though it never opens one
(D [Apple](https://developer.apple.com/documentation/bundleresources/information-property-list/nscamerausagedescription)).
Without it `altool` validates the app and uploads it, and Apple then refuses the
build by mail alone: ITMS-90683, every Apple TV build from 22 to 27 December
2026.

LG's own documentation says nothing about it, and the forum does not say whether
the interface is missing or present and closed. So no list of models decides:
`browserCallMedia()` looks for the interface on the set itself.

It also wants `connectionState` on a peer connection, which Chromium has since
version 72 ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/connectionState)).
Without it nothing says that a connection dropped, and a voice that drops could
not come back (PLAY-159). That leaves out Tizen 5.5, whose engine is Chromium
69, and webOS 5 and older, Chromium 68 at most. I.

A set that fails either test opens no connection and asks the server for no
address of its own. It still marks who is talking, which the server tells every
device (PLAY-154).

## The film under a voice

The film plays at 0.4 of its volume while someone else talks (PLAY-146), through
`TvEngine.setGain`. An engine without it leaves the film as it is.

| Engine | How | Known |
| --- | --- | --- |
| `html`, and a Samsung set's `webview`, `remux` and `shaka` | `volume` on the element | D [HTML](https://html.spec.whatwg.org/multipage/media.html#dom-media-volume) |
| `mpv` | its `volume` property, 0 to 100 | D [mpv](https://mpv.io/manual/stable/#options-volume) |
| `video` (expo-video) | `volume` on the player, 0 to 1 | D [Expo](https://docs.expo.dev/versions/latest/sdk/video/) |
| `avplay` | none: AVPlay has no volume of its own, only the set's | D [Samsung](https://developer.samsung.com/smarttv/develop/api-references/samsung-product-api-references/avplay-api.html) |
| `vlc` on Android TV and Apple TV | libVLC's own volume, 100 being the film as it is | S |

## While its person talks from their phone

The set keeps its connections and its faces, and switches the voices off: a
remote track with `enabled` false plays silence
([W3C](https://www.w3.org/TR/mediacapture-streams/#dom-mediastreamtrack-enabled)).
They are back the moment the phone's microphone goes off, with nothing to set up
again.

## To check on a real television

- A set has one or two hardware video decoders. Whether a face, which the
  browser may decode in one of them, stops the film.
- Tizen: whether a voice is heard over a film that AVPlay plays, and whether the
  film, which cannot be lowered there, leaves the voice clear.
- webOS: whether the interface is there in an app of our own, and whether a
  connection made through it opens.
- Android TV: whether the film keeps its decoder with a face on screen, and
  what the call engine takes of the memory of a 2 GB set.
- Four faces at once on the slowest set that can draw them.
- Apple TV: whether opening the call engine changes how the film sounds, and
  whether a voice comes out of the same speakers as the film.
