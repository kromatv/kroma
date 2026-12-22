# Which devices decode AV1

Why a phone, a Samsung set or an LG set says it plays AV1, and why the others
say no. Read 2026-12-22. **D** documented, **S** read in source, **R** reported
by somebody else, **I** inferred, the reason given. Nothing here was measured on
a device by KROMA.

| Device | Plays an AV1 file | Declares AV1 to the server | Decided by |
| --- | --- | --- | --- |
| Samsung, Tizen 6.0 (2021) and later | yes | no | `packages/core/src/hevc/tv-av1.ts`, `clients/tv-native/src/lib/av1-files.ts` |
| Samsung, up to Tizen 5.5 (2020) | no | no | the same |
| LG Ultra HD, webOS 5.0 (2020) and later | yes | no | the same |
| LG Full HD, or webOS 4.x and earlier | no | no | the same |
| iPhone and iPad whose chip decodes AV1 | yes | yes | `clients/mobile/modules/video-decoders` |
| Android phone whose chip decodes 4K AV1 in 10 bits | yes | yes | the same |
| Every other phone | no | no | the same |
| Apple TV, Android TV | no | no | `packages/core/src/hevc/engine.ts`, not looked into here |

A no is never a dead end: the server re-encodes the picture to H.264. A device
that said yes and then fails to open AV1 asks once more without it.

"Declares AV1" is the `video` list a client sends with an HLS master. A
television never puts AV1 in it, because neither maker lists AV1 for HLS (below).

## Samsung

- Samsung's yearly [TV Video Specifications](https://developer.samsung.com/smarttv/develop/specifications/media-specifications/2021-tv-video-specifications.html)
  list no AV1 in 2019. In [2020](https://developer.samsung.com/smarttv/develop/specifications/media-specifications/2020-tv-video-specifications.html)
  (Tizen 5.5) three model groups have it and `20TV_BASIC2`, the Full HD one, has
  not. From 2021 (Tizen 6.0) to 2026 every listed group has it, Full HD
  included. D.
- The floor is Tizen 6.0 and not 5.5. A 2018 set updated to 5.5 has no AV1
  decoder, and showed a black screen or an endless spinner until its app sent
  H.264 ([Moonfin, issue 568](https://github.com/Moonfin-Client/Smart-TV/issues/568)). R.
- The web engine's own answer is not enough for the same reason: the Tizen 5.5
  emulator says yes with no decoder behind it (tizenshelf/tv-harness, pull
  request 74). R. On Tizen 6.5 a QN700B answers yes to 10-bit AV1
  (Prairie-Server/prairie-smarttv, pull request 160). R. So a browser shell needs
  both the release and the set's yes.
- The pages name no container or protocol for AV1 and never mention it with HLS. D.

## LG

- LG's [AV Format for webOS TV 5.0](https://webostv.developer.lge.com/develop/specifications/video-audio-50)
  lists AV1 in `.mp4`, `.m4v`, `.mov` and `.mkv`, up to 3840x2160 at 60 frames
  and 50 Mbps, for "Ultra HD models". The pages up to webOS TV 26 say the same,
  with more for 8K sets. [4.5](https://webostv.developer.lge.com/develop/specifications/video-audio-45)
  lists none. D.
- The panel decides on the native build (`ExpoWebOS.getPanelSize()`). In a
  browser the user agent gives no panel, so the set's own yes to 4K at 60 frames
  stands for it. I.
- webOS TV 5.x runs Chromium 68 and 4.x runs 53, so Chromium 68 is the floor a
  user agent can show. D ([web engine](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine)).
- LG's [streaming protocol page](https://webostv.developer.lge.com/develop/specifications/streaming-protocol-drm)
  says nothing of AV1 over HLS. D.
- Opus in MKV is listed only from webOS TV 24. D. An AV1 file with Opus sound on
  an older set may play without sound: open.

## iPhone and iPad

- [`VTIsHardwareDecodeSupported`](https://developer.apple.com/documentation/videotoolbox/vtishardwaredecodesupported(_:))
  says whether "the current system supports hardware decode for the specified
  codec", from iOS 11. D.
- The iPhone 15 Pro was Apple's first product to decode AV1 in hardware, in
  AVPlayer and over HLS, and iOS 17 decoded AV1 in software for still images only
  ([Roger Pantos of Apple, September 2023](https://mailarchive.ietf.org/arch/msg/hls-interest/yGhxnphS6jYWmHHa14BZMk2sB8o/)). D.
  So a phone without the chip shows no picture. I.
- The same message says to keep an H.264 or H.265 version for AirPlay, whose
  receiver may have no AV1. The app asks again without AV1 only when the player
  reports an error, so AirPlay from such a phone is open.

## Android phones

- Android has an AV1 decoder from Android 10, in MP4 and Matroska, and requires
  one from Android 14
  ([supported formats](https://developer.android.com/media/platform/supported-formats)). D.
  A software decoder satisfies that, so having one says nothing of a 4K film. I.
- `MediaCodecInfo.isHardwareAccelerated` needs Android 10, and
  `isFormatSupported` weighs the profile from Android 7
  ([`MediaCodecInfo`](https://developer.android.com/reference/android/media/MediaCodecInfo)). D.
  Android 9 and earlier therefore say no.
