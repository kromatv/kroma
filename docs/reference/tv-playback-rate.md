# Playback rate and seeking on each TV engine

What `canChangeRate()` answers for each `TvEngine`
(`packages/tv/src/shared/playback/engine.ts`): whether the backend plays at
0.95x to 1.05x with the pitch kept, without a seek or a rebuffer. Watching
together corrects drift by rate only where it holds (PLAY-109 to PLAY-112 in
`docs/spec/playback/together.md`), and the player's speed row shows only there.
The second half is what each engine reports when a seek lands, which is what
`EngineTogetherPlayer` (`packages/tv/src/shared/playback/engine-together-player.ts`)
times a seek by. Read 2026-12-20. **D** documented, **S** read in source, **I**
inferred, the reason given. Nothing here was measured on a television.

| Engine | Where | `canChangeRate` | Known |
| --- | --- | --- | --- |
| `html` (`<video>`, hls.js or Shaka) | a browser: tv-web, the macOS desktop shell | yes | D, S |
| `html` | an LG set: the webOS shell, or tv-web in its browser | no | D, S |
| `html` | a Samsung set's web engine (the `webview`, `remux` and `shaka` engines) | no | I |
| `avplay` | Tizen | no | D |
| `video` (expo-video) | Apple TV (AVPlayer), Android TV (Media3) | yes | D, S |
| `video` (expo-video) | the native Tizen and webOS builds | no | D |
| `mpv` | the desktop shell | yes | D |
| `vlc` (libvlc-all 3.6.2, VLCKit 3.7) | Android TV and Apple TV, when asked for | yes | D, S, I |

## Rate

### HTML `<video>`

- The `playbackRate` setter changes the speed of a playing element, and the
  user agent "must process attribute changes smoothly and must not introduce any
  perceivable gaps or muting of playback". A pitch-preserving algorithm is on by
  default (`preservesPitch`). D [HTML](https://html.spec.whatwg.org/multipage/media.html#dom-media-playbackrate).
  `preservesPitch` is Baseline since December 2023 ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/preservesPitch)).
- The load algorithm sets `playbackRate` back to `defaultPlaybackRate` (step 8),
  so a re-anchor would drop the rate. The engine sets both, and puts
  `defaultPlaybackRate` back to 1 on `destroy`, because the element outlives it. D [HTML].
- hls.js 1.7.5 writes `playbackRate` only in its latency controller, which
  returns early unless `lowLatencyMode` is on and `maxLiveSyncPlaybackRate` is
  not 1 (`src/controller/latency-controller.ts`). KROMA sets `lowLatencyMode:
  false` (`html-mse.ts`) and leaves the rate at its default of 1. S.
- Shaka 5.3.8 takes a rate set on the element into its own rate controller and
  tells its ABR, with no seek (`onRateChange_` in `lib/player.js`). On a live
  manifest it cancels a rate above 1 at the live edge; the remux is live until
  its last segment is written. S.
- LG: "Playback speed other than 1.0: Not supported", and "Fast Forward &
  Reverse: Not supported", under Media playback in LG's
  [streaming protocol page](https://webostv.developer.lge.com/develop/specifications/streaming-protocol-drm). D.
  In webOS OSE's web engine, the `<video>` that plays a URL (native HLS, a direct
  file) asks the pipeline for sound only at 1.0: `CheckAudioOutput` returns true
  at 1.0 and false otherwise, because `IsSupportedAudioOutputOnTrickPlaying` is
  `NOTIMPLEMENTED` ([`umediaclient_impl.cc`](https://github.com/webosose/chromium108/blob/431ed1c647b24f2337a5883e8011a0c4da73e710/src/media/neva/webos/umediaclient_impl.cc),
  lines 1124 to 1158). S, from OSE, not a TV's firmware. The engine answers no
  for every LG set (`isWebOsRuntime`), whichever MSE library plays.
- Samsung documents `playbackRate` on `<video>` as trick play, with half and
  double speed as examples, and says nothing of the sound
  ([Playback Using Video Elements](https://developer.samsung.com/smarttv/develop/guides/multimedia/media-playback/using-video-elements.html)). D.
  Samsung's TV player mutes at any rate but 1.0 ([.NET Multimedia guide](https://developer.samsung.com/smarttv/develop/tizen-net-tv/guides/multimedia.html)). D.
  That the web engine's `<video>` goes through the same player is I, so the
  engine answers no for a Samsung set (`isTizenRuntime`).

### Samsung AVPlay

- `setSpeed(long playbackSpeed)` takes -16, -8, -4, -2, 1, 2, 4, 8 or 16; over
  HTTP and HTTPS, -8 to 8 "by repeated seeking"
  ([AVPlay API](https://developer.samsung.com/smarttv/develop/api-references/samsung-product-api-references/avplay-api.html)). D.
  No rate between 1 and 2 exists, so the engine has no `setRate`.

### expo-video 58.0.14

- `playbackRate` is 0 to 16, `preservesPitch` defaults to true on Android, iOS
  and tvOS ([docs, SDK 58](https://docs.expo.dev/versions/latest/sdk/video/)). D.
- Android does not match the docs: `VideoPlayer.kt` starts `preservesPitch` at
  false, and the `playbackRate` setter in `VideoModule.kt` builds
  `PlaybackParameters(rate, rate)` unless it is true. S. Media3 time-stretches when the pitch is 1
  ([PlaybackParameters](https://developer.android.com/reference/androidx/media3/common/PlaybackParameters)). D.
  `createPlayer` (`expo-video-player.ts`) sets `preservesPitch` on every player.
- iOS and tvOS: the setter writes `defaultRate` (16 and later) and `rate`, and
  `preservesPitch` picks the `spectral` time-pitch algorithm (`VideoPlayer.swift`).
  S. Apple: `play()` restores `defaultRate`, and setting `rate` is how playback
  changes speed at once ([defaultRate](https://developer.apple.com/documentation/avfoundation/avplayer/defaultrate));
  `spectral` handles rates from 1/32 to 32 ([spectral](https://developer.apple.com/documentation/avfoundation/avaudiotimepitchalgorithm/spectral)). D.
  Setting a nonzero `rate` on a paused player plays it, so the engine holds the
  rate while paused and hands it over on `playingChange`. I, from Apple's note.
- The Tizen and webOS builds implement expo-video on their own players: capi's
  `player_set_playback_rate` returns `INVALID_OPERATION` on streaming and
  Samsung's player mutes at any rate but 1.0; LG's pipeline takes `setPlayRate`,
  which LG documents as unsupported on streams
  (react-native-tv, `packages/react-native-tizen/docs/reference/tizen-media-playback.md`
  and `packages/react-native-webos/docs/reference/webos-media-playback.md`). D,
  as recorded there. `nativeFineRate` (`packages/ui/src/lib/player/native-player.ts`)
  answers no for both, so the engine never touches the rate there.

### mpv

- `--speed=<0.01-100>` slows or speeds playback, and with
  `--audio-pitch-correction` (the default) "playing with a speed different from
  normal automatically inserts the scaletempo2 audio filter"
  ([manual](https://mpv.io/manual/stable/)). D. The desktop shell sets
  neither. The mpv process outlives an engine, so `destroy` puts `speed` back
  to 1.

### libVLC

- `libvlc_media_player_set_rate` may not take effect "depending on the
  underlying media protocol" ([libVLC 3.0](https://videolan.videolan.me/vlc-3.0/group__libvlc__media__player.html)). D.
- In VLC's 3.0 core, read at
  [3.0.21](https://github.com/videolan/vlc/tree/3.0.21/src), an input whose
  demuxer controls its own pace changes rate through `es_out_SetRate`, and
  `EsOutChangeRate` only changes the clock's rate: nothing is flushed
  (`src/input/input.c`, `src/input/es_out.c`). `audio-time-stretch`, on by
  default, keeps the pitch (`src/libvlc-module.c`), and the plane passes
  `--audio-time-stretch` anyway (`VlcPlayerView.kt`, `VlcPlayerView.swift`). S.
  That libvlc-all 3.6.2 and VLCKit 3.7 run this core, and that a direct file
  over HTTP controls its pace, is I. The engine is direct only.

## What each engine reports when a seek lands

| Engine | In place | Re-anchored |
| --- | --- | --- |
| `html` | `waiting` if it was playing and must buffer; then `timeupdate` at the target and `seeked`, once it can play there (D [HTML], the seek algorithm) | `loadedmetadata`, `canplay` |
| `avplay` | in PLAYING, "buffered data is flushed and buffering starts over" (D [AVPlay], `seekTo`); the engine reports the time when the seek's success callback runs, in any state | `onPrepared` |
| `video` | `statusChange` to `loading`, then `readyToPlay`. On Android `timeUpdate` keeps coming while it loads, at the target (S: `emitTimeUpdate` in `VideoPlayer.kt`) | the same, on `replace` |
| `mpv` | `time-pos` at the target: absolute seeks are precise by default (`--hr-seek`, D [manual]), and that `time-pos` follows once playback restarts is I; `paused-for-cache` if it must buffer | `file-loaded` |
| `vlc` | a position change flushes the decoders and reports a cache of 0, then up to 100 (S: `EsOutChangePosition`), which the engine reports as waiting, then ready | direct only |

The expo-video and VLC engines report the target the moment `seekTo` is
called, so `EngineTogetherPlayer` ignores what is reported during that call.

### An AVPlay seek is checked, not trusted

- `seekTo` is asynchronous: "During this async operation, the other API would
  not be allowed" (D [AVPlay]). The engine keeps one seek in flight and holds
  only the newest one asked for meanwhile. Until AVPlay answers, its time
  reports still come from where the film was (I, from the same flush and
  rebuffer), so the engine keeps its clock on the target: a second skip then
  counts from the first one's target instead of from the old position.
- "For HTTP streaming, this method is successful even when the specified
  timestamp is invalid", and "For LIVE stream case, seek position must be within
  DVR range" (D [AVPlay], `seekTo`). Samsung's HLS tag table lists
  `EXT-X-PLAYLIST-TYPE` as not supported
  ([General Specifications](https://developer.samsung.com/smarttv/develop/specifications/general-specifications.html)), D,
  so the server's EVENT master with no `EXT-X-ENDLIST` reads as live there, I,
  which matches AVPlay opening it at its live edge (`hls-start-position.md`).
- A developer reports AVPlay freezing on one frame after a `seekTo` in a live
  HLS stream, with no answer from Samsung
  ([forum](https://forum.developer.samsung.com/t/live-hls-rewind-not-working-avplay-api/1239)). D, a report.
- So `AvplaySeeks` (`packages/tv/src/features/playback/player/avplay-seeks.ts`)
  reopens the source at the target when AVPlay refuses a seek, leaves it
  unanswered for 8 s, or answers it while its next three time reports stay more
  than 2 s from the target without jumping 3 s from the report before. The clock
  stays on the target until one of those reports passes. A reopened
  master is anchored at the target by the server, so it lands. On 2026-12-20 a
  2017 Samsung (Tizen 3.0) did nothing on the player's 10 s skips; which of these
  cases it was is not known.

[HTML]: https://html.spec.whatwg.org/multipage/media.html
[AVPlay]: https://developer.samsung.com/smarttv/develop/api-references/samsung-product-api-references/avplay-api.html
[manual]: https://mpv.io/manual/stable/
