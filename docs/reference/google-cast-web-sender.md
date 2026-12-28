# Casting from a browser with the Google Cast Web Sender

The web client casts to a Chromecast or a TV with Google Cast through Google's
Web Sender SDK and the Default Media Receiver. The bridge is
`clients/web/src/shared/lib/cast/google-cast/`; what to load and what the TV's
status means is the same on every platform, in
`packages/core/src/cast/google-cast/`. This page records the SDK facts that code
depends on, with sources. Read 2026-12-18 unless a date says otherwise. What is
said to be seen on a TV was seen on 2026-12-25 on a 2024 Samsung TV with Google
Cast built in (Cast 1.68, Chromium 90), over test pictures.

## Loading the SDK

Source: [Integrate Cast into your Web Sender App](https://developers.google.com/cast/docs/web_sender/integrate)
and the [Web Sender overview](https://developers.google.com/cast/docs/web_sender). Documented.

- The script is
  `https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1`,
  and `window.__onGCastApiAvailable(isAvailable)` has to be defined before it
  loads. Set up the context only when `isAvailable` is true.
- "Web Sender apps need to support HTTPS", because browsers dropped the
  Presentation API on insecure origins, and casting is not supported in Chrome
  on iOS. `canWebCast` therefore asks for a secure context
  ([`isSecureContext`](https://developer.mozilla.org/en-US/docs/Web/API/Window/isSecureContext))
  and the `Chromium` brand in `navigator.userAgentData.brands`, which Chrome,
  Edge and Opera all send
  ([Sec-CH-UA](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-CH-UA),
  which carries the same list). A browser that sends no such brand never loads
  the script; in one that does, the SDK's own `isAvailable` has the last word.
- `CastContext.getInstance().setOptions({ receiverApplicationId:
  chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID, autoJoinPolicy:
  chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED })`: the Default Media Receiver, and a
  session this origin left open is joined again on the next page.

## Sessions

Sources: [CastContext](https://developers.google.com/cast/docs/reference/web_sender/cast.framework.CastContext),
[CastSession](https://developers.google.com/cast/docs/reference/web_sender/cast.framework.CastSession),
[cast.framework](https://developers.google.com/cast/docs/reference/web_sender/cast.framework),
[chrome.cast.Receiver](https://developers.google.com/cast/docs/reference/web_sender/chrome.cast.Receiver). Documented.

- `requestSession()` "Opens the cast selection UI" and returns a promise of a
  nullable `chrome.cast.ErrorCode`, rejected when no session started. A browser
  lists no devices of its own, so KROMA shows one row, named Google Cast, that
  opens this chooser.
- The chooser opens from a press only. The Presentation API rejects a display
  request from a document without
  [transient activation](https://www.w3.org/TR/presentation-api/#selecting-a-presentation-display),
  which lasts
  [a few seconds](https://html.spec.whatwg.org/multipage/interaction.html#transient-activation-duration)
  after the press. That the Web Sender goes through this check is inferred from
  the overview tying it to the Presentation API, not stated on a Cast page.
- `getCastState()` is `NO_DEVICES_AVAILABLE`, `NOT_CONNECTED`, `CONNECTING` or
  `CONNECTED`, and the first says nothing on macOS and Windows. Chrome does not
  look for devices there when a page asks whether there is one, since looking
  may bring up the system's local network prompt: it starts once its own Cast
  dialog is open
  ([`RegisterMediaSinksObserver`](https://source.chromium.org/chromium/chromium/src/+/main:chrome/browser/media/router/mojo/media_router_desktop.cc)
  and `OnUserGesture` in the same file). A page that hides its Cast button for
  `NO_DEVICES_AVAILABLE` hides the only way to find the TV, so KROMA shows the
  row wherever the SDK is up. Seen on Chrome for macOS, 2026-12-25.
- From macOS 15, Chrome finds devices only with System Settings, Privacy &
  Security, Local Network turned on for it
  ([Chromecast Help](https://support.google.com/chromecast/answer/3249268)).
- `getCastDevice().friendlyName` is the name the user gave the device,
  URI-escaped; `label` identifies it for this profile and origin.
- `endCurrentSession(true)` stops the receiver app; `false` only disconnects.
- `SessionEventType.MEDIA_SESSION` fires with `MediaSessionEventData.mediaSession`
  when a new media session starts, whoever loaded it.

## Loading a title

Sources: [MediaInfo](https://developers.google.com/cast/docs/reference/web_sender/chrome.cast.media.MediaInfo),
[LoadRequest](https://developers.google.com/cast/docs/reference/web_sender/chrome.cast.media.LoadRequest),
[Track](https://developers.google.com/cast/docs/reference/web_sender/chrome.cast.media.Track),
[GenericMediaMetadata](https://developers.google.com/cast/docs/reference/web_sender/chrome.cast.media.GenericMediaMetadata),
[chrome.cast.media](https://developers.google.com/cast/docs/reference/web_sender/chrome.cast.media),
[Advanced features](https://developers.google.com/cast/docs/web_sender/advanced),
[Supported media](https://developers.google.com/cast/docs/media). Documented.

- `new MediaInfo(contentId, contentType)` with the URL as `contentId`;
  `streamType` `BUFFERED`; `duration` in seconds; `customData` is sent along,
  and the bridge also keeps URL to title itself in case the TV does not echo it.
- An fMP4 HLS remux sets `hlsSegmentFormat` and `hlsVideoSegmentFormat` to
  `FMP4`; the receiver assumes MPEG-TS otherwise.
- `LoadRequest.currentTime` is "Seconds from the beginning of the media to start
  playback"; on an anchored remux that is the requested time less the anchor.
- A side-loaded subtitle is `new Track(id, TrackType.TEXT)` with
  `trackContentId` a WebVTT URL, `trackContentType` `text/vtt`, `subtype`
  `SUBTITLES` and a `language`, which SUBTITLES require (`und` when unknown).
- "The Styled and Default Media Receivers allow you to use only the text tracks
  with the API", so an audio change is a new LOAD, and "The list of tracks
  associated with the currently loaded media cannot be changed".
- HLS and any media with tracks need CORS for `Content-Type`, `Accept-Encoding`
  and `Range`, and "Wildcards '*' cannot be used for the
  Access-Control-Allow-Origin header".
- `loadMedia` resolves or rejects to say whether the LOAD "succeeded or failed to
  be sent to the receiver". Whether a stream the TV cannot decode rejects it, or
  only ends idle with `ERROR`, is open; the session steps down a rung on both.

## The media status

Source: [chrome.cast.media.Media](https://developers.google.com/cast/docs/reference/web_sender/chrome.cast.media.Media),
[SeekRequest](https://developers.google.com/cast/docs/reference/web_sender/chrome.cast.media.SeekRequest),
[EditTracksInfoRequest](https://developers.google.com/cast/docs/reference/web_sender/chrome.cast.media.EditTracksInfoRequest). Documented.

- `addUpdateListener(listener)` fires on changes of `currentTime`,
  `playerState`, `customData` and more, with whether the media session is
  still alive.
- `currentTime` "is only updated sporadically"; `getEstimatedTime()` estimates
  the position from the last report.
- `customData` is optional in the media of a status
  ([Media playback messages](https://developers.google.com/cast/docs/media/messages),
  read on 2026-12-28), so the key itself may be missing.
- `playerState` is `IDLE`, `PLAYING`, `PAUSED` or `BUFFERING`; `idleReason` is
  `CANCELLED`, `INTERRUPTED`, `FINISHED` or `ERROR`.
- `play`, `pause`, `seek` and `editTracksInfo` take a request and two
  callbacks. `SeekRequest.currentTime` counts from the start of the media as
  loaded. `new EditTracksInfoRequest([])` shows no text track.

## What the TV does with a load

Read on 2026-12-25 from Google's own Default Media Receiver page, version
3.0.0162 of the receiver framework, run in Chromium over a stubbed Cast platform
against a real server.

- It answers a LOAD at once with an `IDLE` status that names no reason, then
  says `BUFFERING` when the first segment is in. An idle status with no reason is
  a title on its way, never one that ended.
- It hands the load's `customData` back in every status that names the media, to
  any sender that joins the session (read on 2026-12-26). The senders leave the
  title there, where in it the TV's clock starts and how it was sent, so the one
  that was closed can take the title back.
- It seeks a stream that is still being written, in all three of its players
  (Shaka 4.15, Shaka 4.3 and Google's own, read on 2026-12-26): at once, both ways,
  playing or paused, and its answer says where it landed. A second past the end of
  what is listed becomes that end, with no failure.
- It takes a LOAD made of the `media` it reports with another address in it, which
  is how a sender that kept nothing plays the same title from another second. It
  switches no subtitle on for a sender that left it out of the load, but keeps the
  track numbers.
- An MP4 loaded as a plain file is read by the browser itself, ever further
  ahead: 125 seconds of film were in at a picture of 82 seconds. So the ranges it
  asks for do not say where the title is, and the senders always cast the remux.
- It plays HLS with Shaka Player and wants 10 seconds of film
  (`autoResumeDuration`, which only a receiver of one's own can set) before the
  first picture. It reads a growing playlist again about every 8 seconds, so
  told of 6 seconds of film it shows nothing until the next reading. The server
  therefore answers a Cast TV once 12 seconds are listed (`HlsEngine::stocked`).
- A request with no answer after 10 seconds is asked again, four times in all.
- Once the picture is on, it asks for the next segment when it holds about 10
  seconds of film, and about 17 with Google's older player
  (`use_shaka_for_hls: false`), measured on segments of 6 to 8 seconds. Paused,
  it asks for no more film, and goes on reading the playlist. The server takes
  the start of the last segment it sent, less 15 seconds, for what the TV shows
  (`server/src/api/google_cast/watching.rs`).
- A segment refused with `410` is asked for four times in three seconds, then the
  title ends `IDLE` with the reason `ERROR`. A playlist refused that way is asked
  for again every second, and ends nothing while the TV is paused.
- **A master playlist has to name its codecs.** Shaka takes a master without
  `CODECS` for H.264 with AAC (`defaultVideoCodec`, `defaultAudioCodec` in
  [`player_configuration.js`](https://github.com/shaka-project/shaka-player/blob/main/lib/util/player_configuration.js),
  used by `getCodecsForVariantTag_` in
  [`hls_parser.js`](https://github.com/shaka-project/shaka-player/blob/main/lib/hls/hls_parser.js)),
  opens a decoder for that, and fails on the first segment of anything else:
  `LOAD_FAILED` two seconds after the load, and the Cast logo left on the
  screen. Seen on a TV with H.265, which it plays once `CODECS` says so, as
  `hev1` and as `hvc1`. Told of a media playlist alone, Shaka reads the codecs
  from the segments, but the older Shaka and the older Google player that some
  receivers are still given do not. So a Cast TV is always answered a master,
  with `CODECS` and `RESOLUTION` read from the init segment
  (`kroma_media::hls::Variant`), that points at `stocked.m3u8`.
- **A subtitle has to grow with the film.** Beside a subtitle playlist that is
  finished (`EXT-X-ENDLIST`), Shaka takes the film for finished too: it never
  reads the growing playlist again and stops where it ended at the load, still
  `BUFFERING`, with `isLiveDone` in the status. Seen on a TV. A subtitle that is
  one long segment does the same until both lists end. So a Cast TV is given
  `subtitles.m3u8`, which has an entry for each of the film's and ends with it
  (`server/src/api/stream/subtitle_steps.rs`).
- The cues of such a subtitle count from the start of the playlist. Neither
  Shaka, new or old, nor Google's own player goes by `X-TIMESTAMP-MAP` beside
  fMP4, so cues on the clock of the title never show in a film cast from its
  middle.
- A codec the TV does not decode ends in an `IDLE` status with the reason
  `ERROR`, as late as the init segment takes to arrive, or in `LOAD_FAILED`. The
  sender steps down a rung for either, however long it took, as long as no
  picture was shown.
- Its user agent says `CrKey`, on an Android TV as well
  ([Android TV debugging](https://developers.google.com/cast/docs/android_tv_receiver/debugging)).
- A status the TV sends by itself carries no `media`, only its answers to `LOAD`
  and `GET_STATUS` do. A sender keeps what it last knew of the title rather than
  take such a status for another one's.
- A TV may also say nothing more. The sender steps down when no picture came 25
  seconds after the load, and gives up after 60 on the last rung
  (`picture-watch.ts`).
