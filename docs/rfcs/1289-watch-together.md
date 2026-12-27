# RFC 1289: watching together

- Status: **ACCEPTED**
- PR: #1549, for issue #1289
- Affects: `docs/spec/playback/together.md` (new), `docs/spec/playback/README.md` (PLAY-48),
  `docs/spec/accounts/README.md` (ACCT-23), `docs/spec/accounts/notifications.md` (ACCT-186),
  `docs/spec/accounts/kids.md`, areas `area/server` `area/web` `area/mobile` `area/tv`
  `area/modules`

## Summary

People on one server watch the same title at the same moment, each on their own device: a
*Watch together* button beside *Play*, a list of people, *Start*. Anyone can pause or seek and
everyone follows, within 100 ms on players that can change speed and half a second on those
that can only seek. Each person keeps their own audio, subtitles, volume, stream and progress.
Invitations are notifications with *Join* and *Not now*; reactions and short messages are one
button each.

The core owns the contract, the clock and the player side. A first-party module,
`tv.kroma.together`, owns the sessions, the way the `acquisition` point carries requests today.
A server without the module shows no button.

## 2026-12-21: the rooms move to the core

Before any server shipped the `together` point, the rooms moved into the core and
`tv.kroma.together` was removed. The core already held the routes, the clock, the player side
and every screen, so the feature was core code that did nothing without a module. Keeping the
two in step across separate tags was the first cost listed under *What this costs*, and *All in
the core* was the fallback kept for that case.

- The rules are in `kroma-domain`, the rooms in the core database (`together_rooms`, one row per
  room), the service and the sweep in `kroma-engine`. `core.json` has no `together` point.
- The routes, their bodies and the socket frames did not change.
- An invitation is the core notification `together.invited`, with the same *Join* and *Not now*.
- A client offers the feature unless `GET /api/together/rooms` answers 404, as a server from
  before it does.
- `tv.kroma.together` left the official catalog with its source: a release drops a module the
  repository deleted. Its releases 0.1.0 and 0.1.1 stay on GitHub. Both need a server of 0.1.40
  or later, which never calls the point, so an installed copy does nothing and can be
  uninstalled.

## 2026-12-21: the room moves on to the next title

A room held one title for its whole life, so the next episode took each person out of the
room. Now the room moves on, and every player follows it.

- `POST /api/together/rooms/{roomId}/watch` with `{ itemId, seq }` changes the room's title.
  The room starts the new title from 0, as a seek does, and plays once everyone is ready. The
  change is `watch`, and it is a phase change: a command based on an older `seq` changes
  nothing, so when every player's countdown ends at once, only the first moves the room.
- A member who may not see the new title leaves in the same change and still gets its frame,
  which is how their player says why (PLAY-127).
- In a room, the player's own up-next countdown plays the next episode for everyone, and
  *Not now* pauses the room where it is, which calls off everyone's countdown. There is no
  second, room-only countdown (PLAY-124, PLAY-125).
- A player at the end of its title no longer follows a room whose clock ran past that end. It
  used to seek there again on every frame, a few dozen changes a second for every member.

## 2026-12-22: one person, one screen

A person who joined on the phone and then on the television was one member with two players.
Both reported for them, so one that still loaded could hold the room for the other, and closing
the phone took them out of the room the television played.

- **A seat.** Each player names itself when it opens in a room, and
  `PUT /api/together/rooms/{roomId}/seat` with `{ seat }` makes it the one the person watches
  on. The room's member carries that name, and the last device to sit down holds the seat
  (PLAY-165).
- **The device before it** sees another name on its own member. It stops following, pauses, and
  says that the person watches on another screen.
- **Late words change nothing.** A report carries the seat it comes from, and so may
  `POST .../leave`. The server passes over both from a device that no longer holds the seat.
- **Compatibility.** A server from before seats answers 404: the device goes on without one,
  and the server goes by the account alone, as today. An older client names no seat, so its
  reports and its leaving count as they do now.

## 2026-12-22: sending the room to a television

- **The room travels with the order.** A cast `play` may carry a `roomId`. The television opens
  the title in that room and takes the person's seat, so the others see nobody leave. When the
  room is over by then, it plays alone from `positionMs`.
- **The device that sent it** closes its player and says nothing to the room: the seat is the
  television's now. It stays the remote, as after any cast.
- **What the television says.** Its report and `nowPlaying` carry the same `roomId`, so a remote
  knows that others watch too. Taking the title back opens the room on that device, which takes
  the seat back. No `stop` is sent: the television ends its own player when it loses the seat.
- **Next title.** A `skipNext` in a room asks the room for it (`POST .../watch`), so everyone
  follows.
- **Beside the television** (PLAY-138). A phone whose television plays in a room hears that room
  too, with no seat and no report (`RoomPresence`), so it never holds the others up. It does so
  for as long as the television plays, whatever the app shows. The conversation is one per
  device: what was said while the phone played is still there on the remote, and after the
  title comes back.
- **Compatibility.** A television from before this passes over `roomId` and plays alone. So does
  a television that plays through Google Cast, which holds no KROMA session.

## 2026-12-22: faces are sharper than planned

- **Size.** A face is 480 by 480 at 30 frames a second, not 180p at 15: at 180p it blurs on a
  large screen. Each one takes at most 0.6 Mbit/s, and one camera at most 2.4 Mbit/s up
  however many see it, shared between them. In a room of eight with four cameras on, one
  computer sent 2.2 to 2.5 Mbit/s up for each camera, brought each person about 1.2 Mbit/s
  down, and every face stayed at full size, so four cameras is agreed (PLAY-150).
- **One connection for both.** The device that listens asks for the voice and the face from
  the start, and the other sends whichever is on. So a camera that turns on needs no new
  setup. Both travel as one stream, which keeps the lips with the voice.
- **Connected before the camera is.** A camera takes about half a second to open. When the
  person allowed it before, their device says so to the room at once, and the others connect
  while it opens (`CallMedia.allowed`). When they have yet to answer the browser's question,
  the room hears of it once they did.
- **Kept for a minute.** Someone who turns their microphone and camera off sends nothing
  more, but the connections stay, so turning one on again needs no setup and loses no first
  word. The listener lets go after 60 seconds, the other side after 75. The answer says so in
  a line of its own, `a=x-kroma-stays-open`; without it the listener connects again.
- **Sharp from the first frame.** WebRTC starts a picture at 0.3 Mbit/s and climbs. The device
  that sends asks its encoder for 0.6 at once (`x-google-start-bitrate`).
- **Coming back.** A connection nobody answered after 10 seconds, or that stays down for 4,
  is made again after 1 second, then 2, up to 30 (PLAY-159).
- **Only the room.** A device answers the people in the room and nobody else, and hangs up on
  whoever leaves it.

## 2026-12-27: a link lets someone in

An invitation reaches only an account the app can name, and only where its notifications are
read. A link reaches anyone the sender can write to.

- `POST /api/together/rooms/{roomId}/link` answers `{ key }`, to someone watching in the room.
  The room makes its key the first time it is asked for, 18 random bytes, and keeps it while it
  lasts. No frame carries it.
- `POST /api/together/rooms/{roomId}/join` takes `{ key }`. The server first checks that the
  caller may see the title, then counts them as invited, so they may leave and come back.
- The link is `/together/{roomId}?key=`. The room's id alone lets nobody in, because a cast order
  and a television's report name it too.
- An older server answers 404 to `link`, and the app says it could not make one.

## 2026-12-21: talking and faces

People in a room can talk while they watch, and later show their faces, as FaceTime does
beside SharePlay (PLAY-142 to PLAY-161). Voice comes first, on the web and the phone.

- **Device to device.** Sound and pictures go straight from each device to every other one
  (WebRTC, a mesh). A voice is about 32 kbit/s in Opus, so a full room of 8, the room's
  ceiling, sends 7 of them: about 0.25 Mbit/s up. The server forwards no media; a forwarding
  server in the core (an SFU, str0m) is the step after, if rooms grow past 8. A face is small,
  180p at 15 frames a second, about 0.15 Mbit/s, but it goes to every other device too: one
  camera in a full room sends about 1 Mbit/s up, and four cameras bring each device about
  0.6 Mbit/s down. That is why at most four are on (PLAY-150).
- **The server passes the setup.** `POST /api/together/rooms/{roomId}/call/signals` with
  `{ from, to: { userId, peer }, signal }` hands one offer, answer or network path to the
  account of the device it names, as a `together.signal` frame, only while both accounts are
  members of the room. It keeps none. The offer or the answer goes first, then every path at
  once. A candidate of `null` ends the paths, and nobody needs it.
- **A part in the call.** A member who talks or shows their face has `call: { peer, mic,
  camera }` on the room, set with `PUT /api/together/rooms/{roomId}/call`. `peer` names the
  device, chosen by the device for the room, so one account on a phone and a television is two
  devices. A person talks from one device at a time (PLAY-151). A device that only listens
  has no part: it offers a connection to each device that has one, skipping its own account's
  (PLAY-152).
- **Who is heard.** `POST /api/together/rooms/{roomId}/call/speaking` with `{ speaking }`
  sends `together.speaking` to the room, for the screens that show who talks without playing
  voices (PLAY-154). A device that plays the voices measures them itself.
- **Their own frames.** `together.signal` and `together.speaking` are not part of
  `TogetherEvent`, so a room's session passes over them and the call parses its own
  (`CallEvent`).
- **Routes through networks.** Cloudflare's free STUN finds each device's address, and
  `GET .../call/ice-servers` gives it to the members of the call only. When two devices
  cannot reach each other, a TURN relay would forward the encrypted packets. The relay Worker
  cannot hand out TURN credentials yet: a server holds no secret, so the Worker cannot tell a
  KROMA server from anyone else, and would relay any stranger's traffic on our bill. Until
  that is solved, calls go direct or not at all (see Unresolved).
- **Echo.** iOS uses voice processing, with advanced ducking from iOS 17 to lower the film
  only while someone speaks. Android uses call mode, and KROMA lowers the film itself. A
  browser's echo canceller is not sure to remove the page's own video, so the web lowers the
  film while a voice is heard and suggests headphones (PLAY-146, PLAY-147).
- **Steps**, one pull request each: these wire shapes and requirements; the server's routes
  and where devices find each other; web voice; voices on Apple TV and Android TV; phone
  voice, with a new app build for react-native-webrtc; faces on the web and the phone; faces
  on televisions.
- **Compatibility.** An older client ignores `call` and the two frames. A client facing a
  server from before calls gets 404 from `PUT .../call` and shows no call buttons for it.

## Motivation

[Issue #1289](https://github.com/kromatv/kroma/issues/1289) asks for it, and the big services
show both the demand and the cost. Plex removed Watch Together from its new apps in February
2025 and people cancelled Plex Pass over it. Disney+ ended GroupWatch on 18 September 2023.
Prime Video ended Watch Party in 2024. Jellyfin's SyncPlay is the only self-hosted answer, and
its own issues report visible jumps when it corrects and transcoding viewers trailing by about
two seconds.

A self-hosted server is where this belongs: the people are already accounts on it, the files
are already there, and nothing has to leave the house except the streams that already do.

## Proposal

### The experience

The spec chapter is the behaviour ([`playback/together.md`](../spec/playback/together.md)). It
follows SharePlay on purpose: one entry point, no setup, no lobby, no host, the player's usual
controls for everything personal, and a small banner for what someone else did. It differs
where KROMA has no FaceTime call underneath: the session itself is what you start, and the
invitation is a notification.

A clickable simulation of the phone, the television and the web, and a lab that shows players
correcting their drift, was built while writing this RFC and is linked from the PR.

### Where each part lives

| Part | Lives in | What it holds |
|---|---|---|
| Wire types | `packages/client/src/api/together/` | zod schemas for a session, a member, a command and the `together.*` event frames |
| Contract | core point `together` in `server/crates/kroma/points/core.json` | create, join, leave, command, status, react, message, invite; answered by one module |
| Clock | `GET /api/server/time` in the core | the server's clock, answered without a hop to the module |
| Core routes | `server/src/api/together.rs` | `/api/together/*`: checks the caller may see the title (ACCT-21, the maturity ceiling) before forwarding to the module |
| Player side | `packages/core/src/together/` | `RoomClock` and `PlaybackCoordinator`, pure TypeScript, one code for every shell |
| Screens | `packages/app`, `packages/tv`, `clients/web` | the button, the people list, banners, reactions, messages; drawn only when a module answers `together` |
| Sessions | `modules/tv.kroma.together` | sessions and members in its own SQLite, the state machine, presence, invitations through `notify` |

The module needs no network permission. It reaches people through the host's `publish_to`
and `notify`, and the core checks every member's right to the title, including on a change of
title, so a module cannot widen what anyone sees.

### One truth per session

The module holds, per session, a state (`starting`, `playing`, `paused`, `waiting`, `ended`), an
anchor `{ positionMs, atServerMs }` and a `seq` bumped by every change. While playing, the
session is at `positionMs + (now - atServerMs)`. Every frame carries the whole state, so a lost
frame costs nothing and a socket that reconnects fetches the session once.

A command names the `seq` it was based on; an older one is answered with the current state, so
two people pressing pause at once produce one pause. A pause snaps to the originator's frame.
A play is scheduled a moment ahead (the slowest member's one-way delay plus 150 ms, between 200
and 600 ms) so every player starts on the same server instant. A seek waits in `starting` until
every member reports it can play.

### Keeping time

Each client estimates the server's clock the NTP way: eight samples of
`GET /api/server/time`, keeping the one with the smallest round trip, again every 30 s, on
returning to the foreground and when the estimate moves by more than 50 ms. Every 250 ms the
coordinator compares where the player is with where the session is:

| Drift | What the player does |
|---|---|
| under 50 ms | nothing |
| 50 ms to 1.5 s | plays at 0.95x to 1.05x until under 20 ms |
| over 1.5 s | seeks, aimed ahead by how long its own last seek took |

Two engines cannot change speed: Samsung's AVPlay takes only whole-number rates, and LG's
packaged player ignores `playbackRate`. They tolerate 500 ms and then seek, at most once every
10 s. Every TV engine learns to report its speed support and its measured seek time.

### Stalls and presence

A stalled member puts the session in `waiting` for 8 s at most, or not at all after 3 stalls in
2 minutes. A member in the background without picture in picture is `away` and never waited
for. Presence is a beat every 15 s; a member silent for 2 minutes is `gone`.

### Invitations

An invitation is a module notification to named accounts, with the inviter as actor, the
session as subject, the poster as image, an expiry, and two actions: *Join*, a link that opens
the session, and *Not now*, a call to the module that records the decline. The actions carry
the `join` and `later` verbs, which name their label in every language and the push button set
a phone registers once, so no app release is needed. *Not now* goes through a core route rather
than `/api/module/...`, because a Kids session is refused module routes (ACCT-139) and may still
be invited (PLAY-135). A time-sensitive invitation is what a
television shows as a toast. It settles for everyone when the session ends, and for one person
when they join from another device (ACCT-52). Buttons on push notifications for any feature are
separate work, and this waits on it.

### Order of work

1. This RFC and the spec chapter.
2. `feat(client)`: the together domain and `GET /api/server/time`.
3. `feat(server)`: the `/api/together/*` routes and their visibility checks.
4. `feat(modules)`: `tv.kroma.together`.
5. `feat(core)`: `RoomClock` and `PlaybackCoordinator`.
6. `feat(tv)`: speed support and measured seek time on every engine.
7. `feat(web)`: watching together in the web player, with a two-browser Playwright test.
8. The phone, then the television, then sending a session to a TV.
9. Reactions, messages, and the next episode for everyone.

The first gate is two browsers within 50 ms at p95; the second, an iPhone on 4G within 100 ms
and a Samsung within 500 ms.

## What this costs

- A new core point and a domain the clients must keep in step with the module across tags.
- Every TV engine gains speed and seek-time reporting, which must be checked on real devices.
- A promise that is hard to walk back once people use it on a film night, as Plex learned.
- Load is small: one frame per member per change, a beat every 15 s, the clock samples. Eight
  people cost the server eight streams, which they would cost watching apart.

## Compatibility

Nothing breaks. A server without the module shows no button. An older client sees nothing
new; it can still play the title alone. A newer client against an older server sees no
`together` point and shows no button.

## Alternatives

- **All in the core.** One hop less and simpler to ship, but every server carries it whether
  its admin wants it or not. Kept as the fallback if the module boundary proves too costly.
- **Clients following one host's player.** Simpler, but the session dies when the host leaves,
  and every player inherits the host's network.
- **Seek-only correction, as SyncPlay does.** Visible jumps; speed comes first here.
- **Peer to peer.** No server state to trust for visibility, and NAT traversal for TVs.
- **Do nothing.** People keep counting down over the phone.

## Unresolved

- Voice and faces on Samsung and LG televisions: which years of Tizen and webOS carry WebRTC.
- TURN for the calls that cannot go direct (some mobile networks, strict company networks):
  an operator's own TURN server in the server's settings, or credentials from the relay
  Worker once it can tell a KROMA server from a stranger.
- Watching with someone on another server: out of scope until servers can vouch for each other.
- Whether 8 is the right ceiling: decided after the third gate, a session of four on a real
  server.
