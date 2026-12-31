# Surfaces

Status: **SHIPPED** overall. Sections carry their own status below, and so does every
requirement, because the tiering rules are decided while most of the behaviour already ships.

KROMA runs on a television, a phone, a browser, a desktop and a NAS. This file says what
every surface must do, what each may do differently, and what a surface is explicitly
allowed *not* to do, so a missing feature is a decision on record rather than a gap.

It owns the *surface* view: which surfaces exist, what they promise, and which class of
media each can direct-play. It does not own the codec decision. Given a file, a client and
a network, what gets sent is [`playback/`](../playback/)'s job, and what a stream *is* comes
from [`media/`](../media/). This file reads those as facts and states the consequence per
surface. The shared component kit that makes the surfaces look alike is architecture, not
spec.

## The surfaces

Status: **SHIPPED**

**SURF-1** (SHIPPED) - Every client KROMA ships is one of the surfaces named here. A client
that is not in this table is a prototype. The Shell column is a convenience for a reader
looking for the code and is not part of the requirement; the mapping lives in
[`ARCHITECTURE.md`](../../../ARCHITECTURE.md).

| Surface | Shell | Notes |
|---|---|---|
| Web | `clients/web` | The reference implementation |
| Samsung TV | `clients/tizen` | 10-foot UI, remote-only input |
| LG TV | `clients/webos` | 10-foot UI, remote-only input |
| Other TV | `clients/tv-native` | Apple TV / Android TV native |
| Public demo | `apps/demo` | The TV app, the web app and the admin at demo.kroma.tv, each visitor on a server of their own; it reaches no other server |
| Mobile | `clients/mobile` | Offline downloads |
| Desktop | `clients/desktop` | 10-foot UI, gamepad or remote; auto-update |
| NAS | `clients/synology` | Packaging, not a client |

## The baseline

Status: **SHIPPED**. The six rungs are built; the rules about them are **AGREED**.

There is one baseline, and it is the whole definition of the word *KROMA* on a surface.
Every first-class surface does all six rungs; a best-effort surface that drops one says so
here rather than failing silently.

**SURF-2** (AGREED) - A build that cannot do all six rungs below is a **preview**, not a
surface. A preview does not appear in the surfaces table and makes none of this file's
promises.

- **SURF-3** (SHIPPED) - **Sign in or pair.** A surface reaches a server and becomes an
  account on it. Where there is a keyboard this is address plus credentials; on a television
  it is the pairing handshake ([`discovery/`](../discovery/),
  [`docs/tv-pairing.md`](../../tv-pairing.md)).
- **SURF-4** (SHIPPED) - **Browse the library.** A surface moves through the titles the
  account may see, by section and by search.
- **SURF-5** (SHIPPED) - **View a title.** A surface shows a title's artwork, its metadata
  and its editions. Fidelity variants are not offered to a person to choose between
  (MEDIA-10).
- **SURF-6** (SHIPPED) - **Start playback.** A surface plays the title, taking whatever rung
  the device needs ([`playback/`](../playback/)).
- **SURF-7** (SHIPPED) - **Resume.** A surface reopens an in-progress title at the
  server-held position, per user and per version.
- **SURF-8** (SHIPPED) - **Sign out.** A surface ends the session and drops the server from
  the device, revocably.

**SURF-9** (AGREED) - Every capability past the six rungs is a *may*, not a *must*, and a
surface that lacks one records the absence in the capability matrix. The six rungs themselves
are never optional, so "not on TV yet" is answered either by naming the missing capability in
the matrix or, for a rung, by admitting the build is a preview.

**SURF-61** (SHIPPED) - A television or the desktop app that reaches a server nobody owns yet
says so and shows the address to open in a browser.

**SURF-62** (AGREED) - Setting a server up is the web surface's job
([`admin/setup.md`](../admin/setup.md)). No other surface carries a setup of its own.

## First-class and best-effort

Status: **SHIPPED** for who is in which tier, **AGREED** for what a tier commits to.

Surfaces are tiered, and the tier is a commitment, not a description of current polish.

**SURF-10** (AGREED) - Web is the reference implementation. Where two surfaces disagree on a
behaviour, web's is the correct one, unless the other surface's input model forbids copying it.

**SURF-11** (AGREED) - A feature that belongs on more than one surface is not shipped until
web has it. A feature only one surface can carry, offline downloads on mobile or pairing on a
television, is exempt.

**SURF-44** (AGREED) - Web is where the baseline is defined, so web is first-class by
construction and can never regress below it.

- **SURF-12** (SHIPPED) - **First-class.** Web, mobile, desktop and the native television
  shells carry the whole baseline and ship on the release train.
- **SURF-13** (AGREED) - A baseline regression on a first-class surface blocks the release.
- **SURF-14** (AGREED) - A first-class surface may diverge from web where its input model
  demands it, and may never drop a baseline rung.
- **SURF-15** (SHIPPED) - **Best-effort.** The sandboxed television shells, Samsung and LG,
  and the generic web fallback for other televisions carry the baseline but are held to their
  platform's ceiling rather than to web's.
- **SURF-16** (AGREED) - A capability a best-effort surface's platform cannot express, such
  as LAN discovery on Samsung or a codec the panel's decoder lacks, is a recorded absence here
  rather than a defect.
- **SURF-45** (AGREED) - A best-effort surface ships when its platform allows and may lag the
  release train.
- **SURF-17** (SHIPPED) - **The NAS package is not a surface.** It puts the *server* on a
  Synology box. Its users reach KROMA through one of the surfaces above; it has no UI of its
  own and no baseline to meet. It appears here so the reader stops looking for one.

## Capability matrix

Status: **SHIPPED**. The table records what the surfaces do today.

**SURF-18** (SHIPPED) - The matrix below is the record of what each surface must, may and may
not do beyond the baseline. A surface that fails a cell is a defect; a cell saying a surface
does not do something is a decision on record.

| Capability | Web | Mobile | Desktop | TV native | TV sandboxed (Tizen/webOS) |
|---|---|---|---|---|---|
| Baseline (six above) | must | must | must | must | must |
| Input model | pointer | touch | directional | directional | directional |
| Browses for a server on the LAN | no | yes | no | yes | no |
| Announces itself on the LAN | n/a | n/a | n/a | yes | Tizen no / webOS yes |
| Approves a television's pairing | yes (code) | yes (code or scan) | yes (code) | is the TV | is the TV |
| Offline downloads | no | yes | no | no | no |
| Direct-play ceiling | browser codecs | device generation | device generation | panel generation | panel generation |

Browsing and announcing are the surface's *reach*. The per-shell truth, meaning who announces,
who browses and why Samsung cannot, is [`discovery/`](../discovery/)'s, grounded in
[`docs/tv-pairing.md`](../../tv-pairing.md). This table names the outcome; that file names the
mechanism.

### Direct-play by device generation

Status: **SHIPPED** in part; each requirement carries its own.

Whether a file direct-plays is decided per session by [`playback/`](../playback/) against a
device profile. The *class* of media a surface can decode is a surface fact, and it is the
device's generation, not the surface's brand, that sets it.

- **SURF-19** (SHIPPED) - **Browser-backed surfaces**, web and the sandboxed television
  shells, direct-play what the host browser's media stack exposes and cannot exceed it:
  reliably H.264, and on a current engine HEVC, VP9 and AV1 where hardware-backed, inheriting
  that engine's HDR and channel-layout limits exactly.
- **SURF-20** (SHIPPED) - **Native surfaces**, mobile, desktop and the native television
  shells, direct-play to the *device's* own decoder. KROMA reads the generation from the
  device profile and never assumes a newer one than it measures.
- **SURF-21** (SHIPPED) - When a television's older decoder cannot play a file a modern phone
  can, and transcode is capped or disabled, the television says so plainly and names a surface
  that does play it ([`playback/`](../playback/)).
- **SURF-22** (AGREED) - KROMA never papers over a generation gap by silently transcoding for
  a surface that could direct-play.
- **SURF-46** (AGREED) - KROMA never claims a panel decodes a codec its generation predates.

The first-class media truth, which codecs, containers and HDR variants exist, is
[`media/`](../media/); this section only says which surface can take it unmodified.

## Input models

Status: **SHIPPED**. The three models are built; SURF-27 and SURF-28 are **AGREED**.

**SURF-47** (SHIPPED) - The input model is the one thing a surface may *not* copy from web,
because copying it would break the surface. Each of the three models below rewrites the UI
rather than only the event handling.

Desktop is a directional surface, not a pointer one. The shell renders the same 10-foot
experience the televisions render, on a fixed stage, and bridges a gamepad onto the same
events a remote raises. A window with a mouse attached does not make it a pointer app, and
web is where the pointer model lives.

- **SURF-91** (SHIPPED) - Whatever opens shows how to leave it: a page has a way back or
  stands in a menu, a question has a cancel, and any other dialog or panel has a close
  button. A key or a press outside is never the only way. A television is the exception:
  its remote has Back.
- **SURF-92** (SHIPPED) - A sheet that rises from the bottom of a phone has no close button.
  It shows a grabber, and closes when it is slid down, on a press outside, on Android's Back,
  and on Close among the actions a screen reader offers.
- **SURF-23** (SHIPPED) - **Pointer**, on web, is the reference model: dense layouts, hover
  affordances, a visible cursor, right-click and keyboard shortcuts. Every other model is a
  deliberate departure from it. Web is the only pointer surface.
- **SURF-50** (SHIPPED) - From anywhere on web, one key combination (Command+K on a Mac,
  Ctrl+K on Windows and Linux) opens a command menu that reaches every page and action the
  viewer is allowed, and finds titles in the library. It offers nothing the viewer's
  permissions would refuse once chosen, and it gives way to fullscreen playback and to any
  dialog already waiting for an answer.
- **SURF-51** (SHIPPED) - A row in the command menu says what Enter will do, and can offer
  more than that one action: Enter runs the first, Command+Enter or Ctrl+Enter the second,
  and the menu's key lists them all. An admin can turn a module off, restart it or uninstall
  it from its row, and a destructive action asks first.
- **SURF-52** (SHIPPED) - The command menu forgives typos, word order and missing accents,
  and puts first what this profile chose before on this device for the same letters.
- **SURF-24** (SHIPPED) - **Touch**, on mobile, means targets sized for a thumb, gestures for
  scrub and dismiss, no hover state to depend on, and layouts that reflow to a held phone.
  Anything that only works with a cursor is redesigned, not shrunk.
- **SURF-67** (SHIPPED) - On a phone and a tablet, a long press on the app's icon offers to
  go on with the title last watched, and opens search, the viewer's list or the downloads,
  each in one press. A device no one is signed in on offers none of them.
- **SURF-68** (SHIPPED) - On a phone, the player fills the screen when the phone is turned on
  its side and leaves it when the phone stands up again. While the person keeps the phone's
  rotation locked, only the player's own button does either.
- **SURF-75** (SHIPPED) - A phone or a browser that drives a television drives it again after
  it was closed and opened, with the title where the television has it, for as long as that
  title plays.
- **SURF-76** (SHIPPED) - On an iPhone, the title on the television it drives stays in the
  Dynamic Island and on the lock screen, with where it is and the buttons of a remote: pause
  and play, ten seconds back or forward, and stop. They work with the app closed, on a
  television that runs KROMA and on a Google Cast one.
- **SURF-25** (SHIPPED) - **Directional, 10-foot**, on every television and on desktop, is a
  focus ring rather than a cursor: everything reachable by up, down, left, right and OK,
  legible across a room, and no interaction that assumes text entry the input cannot supply.
- **SURF-49** (SHIPPED) - A remote, a gamepad and a keyboard's arrow keys are the same input
  model, because each produces the same directional events. A surface serves the directional
  model by answering those events, whatever device raised them.
- **SURF-26** (SHIPPED) - A television signs in through the pairing handshake precisely
  because a television keyboard is unusable ([`discovery/`](../discovery/)).
- **SURF-27** (AGREED) - A television build that ships a pointer-shaped screen has not met
  the baseline's *view* and *browse* rungs, however complete it looks on a monitor.
- **SURF-28** (AGREED) - A surface serving more than one model, such as a tablet with a
  pointer attached, adapts to the *active* input rather than to the hardware badge.

## Links

Status: **SHIPPED**.

A link to a server opens the browser, because a phone opens an app only for the domains the app
named when it was built, and nobody knows then which servers there will be. One address of
KROMA's own stands for all of them.

- **SURF-80** (SHIPPED) - A link on that address opens the phone app on the page it names,
  whichever server the page is on. Without the app, it opens a page that leads to the app or
  to the server's own page.
- **SURF-81** (SHIPPED) - KROMA never learns which server a link leads to, nor what the link
  carries for it.
- **SURF-96** (SHIPPED) - A shared link does not spell out the server's address nor the page:
  it holds them in fewer characters, which only shortens it and keeps them from a glance.
  Whoever has the link can still open it. Links that spell the address go on opening.
- **SURF-82** (SHIPPED) - Anyone can write such a link, so the app names the server and waits
  for a press before it contacts one it has never been to. That server receives nothing that
  opens an account on another.
- **SURF-83** (SHIPPED) - A link to a server the phone is not signed in to opens its page once
  the person has signed in there.
- **SURF-97** (SHIPPED) - A link to a server that a profile of the phone is on asks no question.
  It opens on the profile in use, by whichever address of its server the link names, or else on
  the profile of that server, once its lock and its PIN are passed. The person chooses when
  several are there.
- **SURF-85** (SHIPPED) - A film's or a show's page offers *Share* on a phone and in the
  browser, and hands over such a link to it. The link names the address of the server that works
  away from home, when the server knows one.

## Offline

Status: **SHIPPED**, with the OS-managed rows below deliberately deferred.

**SURF-29** (SHIPPED) - **Only mobile is offline.** Web, desktop and every television hold no
library on the device and do nothing without a reachable server.

That is a decision, not a gap. A browser tab and a shared living-room television are the
wrong places to accrue gigabytes of a personal library, and the storage, eviction and
reconciliation cost is not worth paying five times.

- **SURF-30** (SHIPPED) - A downloaded title plays with no server connection.
- **SURF-70** (SHIPPED) - A downloaded title opens where the person left it, on this device or
  another, and its row in the downloads shows how far that is.
- **SURF-48** (SHIPPED) - A download is a single progressive file: the raw original when the
  device direct-plays it, and otherwise one the server produces, re-encoding the picture only
  when the device cannot decode it ([`playback/`](../playback/)).
- **SURF-63** (SHIPPED) - An interrupted download resumes where it stopped, a converted one
  included, even one the server had not finished making when the connection broke.
- **SURF-71** (SHIPPED) - A file the server made for a download leaves the server's disk once
  the device has it whole, and a day later when no device ever took it.
- **SURF-64** (SHIPPED) - A download keeps every audio track unless the viewer asks, on that
  device, to keep only their preferred audio language; a title without it keeps them all.
- **SURF-65** (SHIPPED) - A device that decodes AV1 can ask for a **smaller download** instead:
  a 720p or 480p picture the server makes itself, offered with about how much it will weigh
  only when it saves at least 30 % of the file. The original stays as it is.
- **SURF-66** (SHIPPED) - The server makes smaller downloads only while nobody watches or
  browses, stops as soon as somebody does, and goes on from there later. It measures itself
  first, so a modest server makes a plainer picture and one that is too slow offers none.
  The person who asked is told when theirs is ready, and can give it up before that.
- **SURF-93** (SHIPPED) - For the accounts the owner gives light downloads to, a server with a
  video chip makes the smaller download as soon as it is asked for, at most 720p, in H.265
  where the chip is quick at it and the device plays it, and H.264 otherwise. The device takes
  it while it is made. The offer says so, with about how much it will weigh. A title in HDR has
  none.
- **SURF-95** (SHIPPED) - A title already in H.265, of at most 1080p, is made light without a
  video chip on a device that plays it, and keeps the size of its picture. The server learns
  how quick it is at it. Where all of a title would take it longer than four and a half
  minutes, the parts that weigh the least stay as they were.
- **SURF-94** (SHIPPED) - A light download stands still while anybody watches and goes on after,
  one title at a time, and is not made any further once the person gives it up.
- **SURF-72** (SHIPPED) - A viewer can give the phone some room to fill by itself with what
  they are likely to watch next: the next episodes of what they are watching, then their list.
  It is off until they do, runs only on Wi-Fi while the app is open and nothing plays, and
  steps aside for a title they ask for. A title it took goes once watched, one they deleted is
  not taken again, and one they downloaded themselves is never touched.
- **SURF-73** (SHIPPED) - While titles download, the downloads say when each of them and all
  of them will be on the device, at the speed of the last few seconds, and say so when
  nothing arrives. What the device holds is grouped by show, in the order it is watched.
- **SURF-79** (SHIPPED) - On an iPhone, the downloads under way stay in the Dynamic Island and
  on the lock screen until they are done: how many titles are left, how much of all of them is
  here, the time left, and a button that pauses them. The last one is told by itself, with its
  name and its own size. The time goes by with the app closed, and the last title says so once
  it is on the device.
- **SURF-31** (SHIPPED) - Downloads survive backgrounding and app kills, and are re-adopted
  on the next launch.
- **SURF-84** (SHIPPED) - A phone paces what an app downloads in the background, so while the
  app is open its downloads run as ordinary transfers. Leaving the app or coming back to it
  loses nothing of what has arrived, and the page that lists them keeps the screen on while
  one of them moves. Once the app is left, the phone is told that somebody waits for them, so
  that a locked phone does not hold them back like upkeep.
- **SURF-74** (SHIPPED) - Nothing the phone keeps is lost to a bad moment. An app woken while
  the phone is locked waits to be able to read its accounts and downloads rather than take
  them for none, and a list or a setting being written when the app stops is either the old
  one or the new one, never half of it.
- **SURF-77** (SHIPPED) - An iPhone or iPad lists each downloaded film and episode by its
  title in its own storage settings and in Files, where the person can delete one. Nothing
  else the app keeps shows there, and a title deleted there leaves the app's downloads.
- **SURF-78** (SHIPPED) - Downloads stay out of the iPhone's or iPad's backup, to iCloud or
  to a computer: the server still has them, and films would fill it.
- **SURF-90** (SHIPPED) - On an iPhone or iPad, a download is one file: the film with its
  subtitles, the pictures of its scrub bar, its poster and what the server says of the title.
  Files shows it with that poster, and opened there, it plays in KROMA for the profile that
  downloaded it. A download made by an earlier version becomes one without being downloaded
  again, and an app stopped halfway loses nothing.
- **SURF-32** (SHIPPED) - Progress reports that could not be sent queue on the device and
  flush under the furthest-position rule once the server is reachable
  ([`playback/`](../playback/)).
- **SURF-69** (SHIPPED) - With its server out of reach, the app says that it is offline, never
  that something failed, and leads to the downloads. It says so over the screen once per
  outage, and takes that down by itself when the server answers. On Wi-Fi, for a server at a
  public address, it adds that the network may be blocking that address.

### OS-managed download rows

Status: **DESIGN, NOT IMPLEMENTED**

**SURF-33** (DESIGN, NOT IMPLEMENTED) - Rows with a poster in the OS storage manager, for
downloads the system may delete by itself when the device is full, are deferred as a unit.

What shipped instead is SURF-77: a plain row per title, with its name, date and size, that
the person can delete. That is the half users asked for. The rest needs downloads that the
system manages (`AVAssetDownloadTask`, a finite VOD playlist, tokenised segment URLs): a
server-plus-native-plus-player project, iOS-only, with no Android equivalent to match. It is
deferred as a unit rather than half-built. The full record, and what it would take, is in
[`../architecture/mobile-offline-system-storage.md`](../../architecture/mobile-offline-system-storage.md).

## Packaging and updates

Status: **SHIPPED** for web, desktop and the NAS package; **AGREED** for the stores.

Each surface ships and updates the way its host expects. Deploy mechanics are
[`admin/`](../admin/)'s; here is the product-level shape.

**SURF-34** (AGREED) - A surface stays current without asking a person to babysit it.

- **SURF-35** (SHIPPED) - **Web.** The server serves the web surface itself. There is no
  separate install and no version skew: updating the server updates the web surface, and a
  browser always loads the version its server ships.
- **SURF-36** (SHIPPED) - **Desktop.** The app checks for, fetches and applies updates in the
  background, and a person is never asked to reinstall to stay current.
- **SURF-37** (AGREED) - **Mobile.** The app updates on the store's cadence, so a server
  tolerates a range of shipped app versions because a person's phone updates on its own
  schedule.
- **SURF-38** (AGREED) - **Televisions.** Each television updates through its own platform's
  channel. KROMA never self-updates a television; the platform does, on its terms.
- **SURF-39** (AGREED) - **NAS.** The Synology package installs and updates through Package
  Center. It ships the *server*, so everything it serves follows the web rule above. Today a
  person installs it by hand from a downloaded package ([setup guides](../../setup/README.md));
  a published source URL is what turns this SHIPPED.

- **SURF-98** (SHIPPED) - The phone app and the television app offer other icons in their
  settings: KROMA's wheel, its light and its Kromies. The one chosen shows on the Home Screen
  at once, for that device alone, and an update of the app keeps it. The choice is absent
  where the system fixes the icon at installation: Samsung, LG, the web and the desktop.

### Version skew

Status: **SHIPPED**, from [RFC 627](../../rfcs/627-version-compatibility.md).

A television updates on its vendor's schedule (SURF-38) and a server on its operator's, so an
app and its server are often from different releases. Each side has to know when the gap is
too wide, and say so in words a person can act on. Apps released before these rules send no
version, so the rules hold from the release that adds them. The oldest version is one number
for every app, since every app ships under the product's version, and a canary build counts
as the release it leads to.

**SURF-53** (SHIPPED) - Every app tells its server which app it is and which version, on every
request.

**SURF-54** (SHIPPED) - A server states the oldest app version it serves, where an app can read
it before signing in.

**SURF-55** (SHIPPED) - A server states its own version where an app can read it before
signing in.

**SURF-56** (SHIPPED) - The release that raises the oldest app version a server serves says so
in its release notes.

**SURF-57** (SHIPPED) - An app older than the oldest version its server serves shows one screen
saying so, with how to update it.

**SURF-58** (SHIPPED) - An app never reports being too old as a playback or feature error.

**SURF-59** (SHIPPED) - A server treats a request that names no app version as coming from an
unknown version, never as too old.

**SURF-60** (SHIPPED) - An app that needs a newer server than the one it reached shows one
screen saying so, naming the server version it needs.

## Deprecation

Status: **AGREED**

**SURF-40** (AGREED) - A surface is dropped when its host platform can no longer meet the
baseline, such as a browser generation KROMA can no longer target, a television OS the vendor
has abandoned, or a mobile OS below the floor the app can build against. Deprecation is
announced, never silent.

- **SURF-41** (AGREED) - **Notice first.** A surface entering deprecation tells its users *in
  the surface* before it stops working: what is ending, when, and which surface to move to. A
  person is never met with a dead app and no explanation.
- **SURF-42** (AGREED) - **Sessions survive the app.** A deprecated surface's sessions are
  ordinary sessions. They keep working until the surface is retired and revoke from the device
  list like any other ([`accounts/`](../accounts/)). Retiring a surface does not strand an
  account.
- **SURF-43** (AGREED) - **The library outlives any surface.** Nothing about a person's
  library, watch state or account is tied to a surface, since it is the server's, so moving to
  another surface loses only the retired app, never the account behind it. Every surface is a
  replaceable window onto the same server.
