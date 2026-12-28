# Google Cast: speaking to a device without Google's library

What the iPhone app relies on when a button of the remote is pressed on the Lock
Screen. Google's library lives only while the app is open, so
`clients/mobile/modules/tv-remote/` opens a connection of its own, gives one order
and closes it. Read 2026-12-26.

## Sources

- **PROTO**: Open Screen, `cast_channel.proto`,
  <https://chromium.googlesource.com/openscreen/+/HEAD/cast/common/channel/proto/cast_channel.proto>.
- **FLOW**: Open Screen, "Cast Protocol Flow Overview",
  <https://chromium.googlesource.com/openscreen/+/HEAD/cast/docs/protocol_flow.md>.
- **MEDIA**: Google, "Media playback messages",
  <https://developers.google.com/cast/docs/media/messages>.
- **TV**: read on a Samsung QN90D with Cast 1.68 on 2026-12-25, and on Google's
  receiver page on 2026-12-26.

## The connection

- The sender opens a TCP connection to the device and a TLS session over it. The
  device announces port 8009. (FLOW)
- The device shows a certificate it signed itself, and asks nothing of the sender.
  (TV) Google's own senders check in a first exchange that the device is a genuine
  one. (FLOW) Ours does not: it sends no secret, and leaves alone a device that does
  not say it plays the title this phone put there.
- A message is a `CastMessage`, a protocol buffer: version `0`, source,
  destination, namespace, payload type `0` for text, and the payload, which is JSON.
  (PROTO) Four bytes stand before it with its length, the highest first. (TV)

## The conversation

- `CONNECT` in `urn:x-cast:com.google.cast.tp.connection` opens the way to a
  destination: `receiver-0` for the device, then the `transportId` of the
  application that runs, which `GET_STATUS` to `receiver-0` names. (TV)
- The device sends `PING` in `urn:x-cast:com.google.cast.tp.heartbeat` and wants
  `PONG`. (TV)
- An answer carries the `requestId` of its question. (MEDIA)
- `PLAY`, `PAUSE` and `SEEK` name the `mediaSessionId` of the last status, and are
  answered with a `MEDIA_STATUS`, or with `INVALID_REQUEST` or
  `INVALID_PLAYER_STATE`. A `LOAD` that fails is answered with `LOAD_FAILED`.
  (MEDIA)
- A status holds `media` only when it changed, so the first one read is kept.
  (MEDIA)
- `STOP` to `receiver-0` with the application's `sessionId` ends the application.
  (TV)

What the receiver does with an order once it has it is in
[`google-cast-web-sender.md`](google-cast-web-sender.md).
