# Television: hearing and seeing the others in a room

Which televisions can carry a watch-together room's voices and faces, how the
player lowers the film under a voice on each engine, and what is still to check
on a real set. A television only listens (PLAY-153 in
`docs/spec/playback/together.md`): it opens no microphone and no camera. The
connections are in `packages/room-call/src/browser/`, the player's side in
`packages/tv/src/features/playback/room/`. Read 2026-12-22. **D** documented,
**F** said by the vendor's staff on its forum, **I** inferred, the reason given.
Nothing here was measured on a television.

## Which sets have WebRTC

| Set | WebRTC | Known |
| --- | --- | --- |
| Tizen 5.5 to 10.0 | yes | D [Samsung](https://developer.samsung.com/smarttv/develop/specifications/web-engine-specifications.html) |
| Tizen 5.0 | partly | D [Samsung] |
| Tizen 4.0 and older | no | D [Samsung] |
| webOS | "only available on contracted partner apps" | F [LG](https://forum.webostv.developer.lge.com/t/inquiry-regarding-webrtc-support-on-webos-tv/28059) |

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
| `vlc` | not wired | |

## To check on a real television

- A set has one or two hardware video decoders. Whether a face, which the
  browser may decode in one of them, stops the film.
- Tizen: whether a voice is heard over a film that AVPlay plays, and whether the
  film, which cannot be lowered there, leaves the voice clear.
- webOS: whether the interface is there in an app of our own, and whether a
  connection made through it opens.
- Four faces at once on the slowest set that has the interface.
