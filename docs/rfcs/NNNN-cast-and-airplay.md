# RFC NNNN: playing on a Chromecast or an AirPlay TV that has no KROMA app

- Status: **ACCEPTED**
- PR: #1506, #1507, and the Google Cast senders
- Affects: `packages/core/src/cast/google-cast`, `packages/ui` cast services,
  `clients/mobile`, `clients/web`, and the CORS of the server's ticketed byte routes

## Summary

Let a KROMA client send playback to a television that speaks Google Cast or AirPlay and
runs no KROMA app. Everything happens in the client that sends: it finds the TV on its own
network, hands it a URL the server already serves, and keeps the resume point itself. The
server neither looks for a TV nor drives one. A byte route a URL carries a ticket for
answers CORS, which a Cast receiver needs to read HLS and text tracks, and a stream a Cast
receiver asks for is one of its own, listed once it holds enough film to start.

KROMA-to-KROMA casting stays as it is, and stays the path for TVs that run the app.

## Motivation

Casting used to reach a television only when it ran the KROMA app and was signed in to the
caller's account (`server/src/api/cast.rs`). Plenty of screens cannot run the app: a
Chromecast without Google TV, an AirPlay 2 TV from Samsung, LG, Sony or Vizio, any TV in a
guest room or at a friend's. The phone's only option there was screen mirroring, which
re-encodes its own screen, drains its battery and stops when it locks.

## The constraint

Decided 2026-12-18: client only, nothing on the server, so it works on any TV and any
network as long as the client shares the TV's network. That rules out the earlier draft of
this RFC: no Custom Web Receiver hosted at `cast.kroma.tv`, no cast ticket, no `bases` list,
no server-side discovery or control.

## Design

### AirPlay

The sender stays the player. AVPlayer or Safari hands the URL to the TV, the TV fetches it,
and the sender keeps the clock, the heartbeat and the progress reports.

- **One cast button.** AirPlay is not a button of its own: it is one row of the cast
  menu, beside the KROMA televisions and the Google Cast devices, in the portrait header
  and the landscape controls alike.
- **iPhone app.** The AirPlay row of the player's device list is expo-video's
  `VideoAirPlayButton`, drawn clear over the whole row, since only the system's picker
  lists AirPlay screens; the list closes once that picker does. `allowsExternalPlayback`
  is on, and the cast button lights up while `isExternalPlaybackActive` is. While it is on,
  the phone shows the title's backdrop and where the picture went (`AirPlayStage` in
  `@kromatv/app`), and every control still drives the film. AVPlayer keeps the app alive
  with the phone locked, so the heartbeat and the resume point go on.
- **Safari.** An AirPlay row in the screen picker, offered only while
  `webkitplaybacktargetavailabilitychanged` reports a target and the engine plays a source
  AirPlay can carry: a direct file or Safari's own HLS, never Media Source Extensions. The
  picker opens inside the press, because Safari opens it only from the viewer's gesture,
  and when AirPlay is the only screen in reach the cast button opens it at once.
- **The kit.** `Player.Elsewhere` covers the stage while the picture plays on another
  screen, and the page draws no subtitle and no glow under it. `flags.cast` stays the one
  control, and the icon set draws the AirPlay mark (`<Icon name="airplay" />`).
- **Subtitles.** From the iPhone, the chosen subtitle reaches the TV through the stream's
  WebVTT rendition, the road picture in picture already takes. From Safari, not yet: a
  source change remounts the video element, and the new element is not on AirPlay until the
  viewer picks the screen again.

AirPlay does not reach the Android app, Chrome, Firefox or the desktop app.

### Google Cast

Google's **Default Media Receiver** (`CC1AD845`) plays the stream. It needs no registration
with Google, no hosting and no developer account.

- **Mobile, iOS and Android.** `react-native-google-cast` 4.9.1 through its Expo config
  plugin. `app.json` adds `_googlecast._tcp` and `_CC1AD845._googlecast._tcp` to
  `NSBonjourServices`, and the local-network prompt names casting. The Android Cast
  framework is pinned, not left to `+`. The bridge lives in
  `clients/mobile/src/lib/google-cast`.
- **Web.** `cast_sender.js`, loaded once signed in, and only where Google offers it: a
  secure context in a Chromium browser (Chrome, Edge, Opera). The Google Cast row shows
  wherever the script is up, with a TV found or not, because Chrome looks for one on macOS
  and Windows only once its own chooser is open. The bridge lives in
  `clients/web/src/shared/lib/cast/google-cast`.
- **One session for both.** `GoogleCastSession` in `@kromatv/core` holds everything the two
  senders share, against a small `GoogleCastBridge` each platform implements: what to load,
  which tracks, how to step down, when to save the resume point. `CastProvider` takes the
  bridge as its `googleCast` prop and lists each Cast device as one more receiver row, after
  the KROMA TVs, so the remote screen, the mini bar and the web cast bar did not change.

What the session does:

1. **Picks a stream the TV decodes.** It tries three rungs in order: Google TV (H.264, HEVC
   including 10-bit, VP9; AAC, MP3, Opus, FLAC, Vorbis), the same capped at 1080p, then the
   Chromecast floor (H.264, AAC and MP3). It plays the file directly when it is MP4, M4V,
   MOV or WebM with one audio track the rung decodes, and the server's fMP4 remux shaped by
   the rung otherwise. A LOAD the TV refuses, an error before it showed a picture, or one
   within 20 seconds of that picture, reloads on the next rung that changes the stream, at
   the same spot. The rung that worked is kept for that device.
2. **Opens on the account's languages.** The audio track and subtitle follow the account's
   preferences, as on every other client.
3. **Changes audio by reloading.** The Default Media Receiver switches text tracks only, so
   another audio track is a reload at the same position.
4. **Sends subtitles as text.** A direct file side-loads the subtitle's WebVTT route as a
   text track; the remux carries it as its WebVTT rendition. Image subtitles (PGS, VobSub)
   stay unavailable, as they are on every client.
5. **Keeps the ticket fresh.** It refreshes the session before every LOAD, so the 12-hour
   media ticket in the URL never expires in the middle of a film.
6. **Survives a long pause.** The server lets a remux go after 180 seconds with no segment
   read, so a remux paused longer resumes as a reload at the position.
7. **Saves the resume point** every 10 seconds while playing, and on pause, stop, the end of
   the title, and when the session ends or another title takes over.
   A sender that slept for more than 90 seconds saves nothing until it knows the TV again:
   on waking, its SDK first repeats where the title was when it fell asleep.
8. **Leaves the TV when an admin says so.** The server names the viewing after the account
   and the title, `google-cast-<user>-<item>`, so the sender hears its end as a player does,
   stops the TV and shows what the admin wrote.

AC-3, E-AC-3, DTS and TrueHD are never sent as they are: Cast passes AC-3 and E-AC-3
through to the HDMI sink without decoding them, which depends on what sits behind the TV.
The remux turns them into stereo AAC.

### The server

`server/src/api/origin/ticketed.rs`: a request to `/api/items/{id}/stream`, `/hls`,
`/subtitles`, `/storyboard` or `/storyboard.img` whose URL carries a non-empty `?t=` ticket
gets a readable CORS answer, the origin echoed (Cast refuses `*`). The ticket is what
authorises the bytes, so nothing a browser could not already fetch with that URL becomes
readable.

The TV reads with the ticket of the device that cast to it, and is another player than the
one on that device. The remux asked for with `?cast=1`, or by a user agent that says
`CrKey`, therefore has an opener of its own: before that, a phone still playing the title
and the TV took the film away from each other each time one of them read its playlist. The
same request is answered once 12 seconds of film are listed, since the receiver shows
nothing under 10.

## What this costs

- **The phone matters more on Cast than on AirPlay.** A Cast TV plays with the sender gone,
  and tells the server nothing. iOS suspends a Cast session in the background, so a locked
  iPhone saves nothing until it is woken; Android keeps going from the cast notification.
  The server therefore goes by what the TV reads: each segment of a remux that a `CrKey`
  player is sent saves the resume point, 15 seconds before that segment, and keeps a live
  session, so the admin dashboard and the play history have the title. A TV that reads the
  playlist and asks for no film in 20 seconds is shown as paused. An admin who stops it
  leaves it without film: the receiver gives up within seconds, and a paused one when it is
  played again. A file sent as it is, in ranges of bytes, is not followed yet, so there the
  resume point is still the sender's.
- **Google's script on the web page.** Chromium users load `cast_sender.js` from
  `gstatic.com` after sign-in.
- **SDK churn on mobile.** The Google Cast iOS SDK leaves CocoaPods after 4.8.6, and
  `react-native-google-cast` 5 is a Nitro rewrite.
- **Web users on plain http get no Cast button.** Google offers the Web Sender only on a
  secure context, so `http://<LAN IP>:4040` has none; https and localhost do.

## Compatibility

Nothing breaks. A client that ships none of this behaves as before, and an older mobile
build keeps casting to KROMA TVs. The spec's PLAY-48, which says KROMA does not hand off a
session as a first-class gesture, predates both kinds of casting and moves in its own
change.

## Alternatives

- **A Custom Web Receiver at `cast.kroma.tv`,** the earlier draft of this RFC. It could
  probe the TV's decoders and report progress itself, at the cost of a hosted service every
  install depends on, a Google registration, a second player to maintain, and a server-side
  cast ticket. Ruled out by the constraint.
- **Server-side Cast control** over mDNS and CASTV2, as Home Assistant does. It needs the
  server on the TV's network, which a server on a VPS or behind Docker bridge networking is
  not. Ruled out by the constraint.
- **Mirroring.** Works with no work from us, at the cost in Motivation.
- **DLNA and UPnP renderers.** Out of scope.

## Unresolved

All of it waits on real hardware: the Chromecast with Google TV HD, the Apple TV, the Samsung
TV and an iPhone.

- **Plain http media from an https receiver.** At home the TV fetches from the sender's own
  base, `http://<LAN IP>:4040`. Whether current Cast firmware loads HLS and WebVTT over plain
  http from a LAN address is unverified.
- **The remux's EVENT playlist** under a receiver that expects `BUFFERED` media, and which
  track id the receiver gives the remux's subtitle rendition.
- **What AirPlay 2 TVs accept.** No vendor documents it.
- **Safari subtitles on AirPlay** (see AirPlay).
- **Cast Connect,** so a Google TV that runs KROMA opens the native app: its own decision.

## References

- Cast supported media: https://developers.google.com/cast/docs/media
- Web sender, secure context: https://developers.google.com/cast/docs/web_sender/integrate
- Text tracks only, and CORS: https://developers.google.com/cast/docs/web_sender/advanced
- iOS sender, sessions suspended in the background: https://developers.google.com/cast/docs/ios_sender/integrate
- react-native-google-cast: https://github.com/react-native-google-cast/react-native-google-cast
- AirPlay with MSE: https://webkit.org/blog/15036/how-to-use-media-source-extensions-with-airplay/
- expo-video: https://docs.expo.dev/versions/latest/sdk/video/
- The Web Sender facts this code relies on: `docs/reference/google-cast-web-sender.md`
