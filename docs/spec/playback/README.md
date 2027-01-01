# Playback

Status: **SHIPPED** in part. Direct play, the rungs, resume and the failure messages are
built; the compromise badges and the reconciliation rules are decided. Sections and
requirements carry their own status below.

The core promise: the file plays, unmodified, wherever possible. Everything else is a
fallback, and every fallback is a compromise that is made visible and explained. KROMA
never quietly degrades a stream and hopes nobody notices.

Codec truth, what a stream actually is, lives in [`media/`](../media/). The per-device
capability matrix lives in [`surfaces/`](../surfaces/). Who is allowed to watch a title at
all lives in [`accounts/`](../accounts/). This file owns the *decision*: given a file, a
client and a network, what gets sent, and what is given up to send it.

## Direct play

Status: **SHIPPED**. The path is built; the conditions it tests are **AGREED**.

**PLAY-1** (SHIPPED) - Direct play means the client fetches the original file, byte for byte,
and decodes it itself. The server does nothing but serve bytes and honour range requests.
This is the default, the goal, and the only path with no compromise.

A file direct-plays when **all** of the following hold:

- **PLAY-2** (AGREED) - The client declares it can demux the **container**
  ([`surfaces/`](../surfaces/)).
- **PLAY-3** (AGREED) - The client can decode the **video stream**, meaning codec, profile,
  level, bit depth and HDR variant, in hardware, as declared for that device generation.
- **PLAY-4** (AGREED) - Every **audio stream the person might select** is decodable by the
  client at its native channel layout, or is passthrough-capable to a connected receiver.
- **PLAY-5** (AGREED) - The chosen **subtitle**, if any, is either a format the client renders
  itself or a sidecar it can fetch alongside.
- **PLAY-6** (AGREED) - The **link** sustains the file's peak bitrate. On a local network this
  is assumed; on a remote one it holds only when measured throughput clears peak with
  headroom.

The capability inputs are surface facts and are not restated here; KROMA reads them from the
device profile. The decision below is what KROMA does with them.

## The fallback ladder

Status: **SHIPPED** for the rungs, **AGREED** for the rules about choosing one.

**PLAY-7** (AGREED) - When a title cannot direct-play, KROMA walks a fixed ladder and stops at
the first rung that works. Each rung gives up strictly more than the one above it.

**PLAY-8** (AGREED) - Change the least: the video stream is never touched while a cheaper
change on another stream would do.

- **PLAY-9** (SHIPPED) - Rung 1, **direct play**. The original file, untouched. No compromise.
- **PLAY-10** (SHIPPED) - Rung 2, **remux**, also called direct stream. The video and audio
  *bitstreams* are copied unchanged into a container the client can demux. Nothing is
  re-encoded, picture and sound are bit-identical, and it is cheap and near-instant.
- **PLAY-11** (SHIPPED) - Rung 3, **audio-only fallback**. The video is still copied and one
  audio stream is dealt with: passthrough to a receiver if the client can pass the bitstream
  on, else a downmix of a multichannel track to stereo when the client cannot decode the
  layout, else transcoding the audio to a codec the client decodes.
- **PLAY-12** (AGREED) - Video is never touched to solve an audio problem.
- **PLAY-13** (AGREED) - Rung 4, **subtitle burn-in**. Only when a selected subtitle can
  neither be rendered by the client nor delivered as a sidecar, such as bitmap subs on a client
  with no overlay. It forces re-encoding the video, so it sits below audio fixes: a subtitle
  preference must not silently cost picture quality.
- **PLAY-14** (SHIPPED) - Rung 5, **video transcode**, the last resort. The video stream is
  re-encoded to a codec, profile and bitrate the client can decode, downscaling resolution and
  tone-mapping HDR to SDR only as far as required. This rung always loses quality and costs
  the server real work.

**PLAY-15** (AGREED) - KROMA takes the highest rung that satisfies the client and does not
skip rungs for convenience. If remux suffices it remuxes; it does not transcode because a
session is already warm.

**PLAY-171** (SHIPPED) - KV1, KROMA's own video engine, does rungs 2 and 3 for the accounts the
owner gives it to, and nobody has it until then. A file it cannot read is played as it is for
everyone else, so turning it on never makes a title fail.

- **PLAY-173** (SHIPPED) - Sound KV1 has to convert for a television that decodes Dolby becomes
  Dolby Digital 5.1 when the track has more than two channels, so a home cinema plays it on its
  six speakers. Anywhere else it becomes stereo.
- **PLAY-174** (SHIPPED) - Where the person picked Standard, Night mode or Boost and KV1 converts
  the sound, speech is brought to the same level from one title to the next, by what the server
  measured of the title's main track, and nothing is played past full scale.
- **PLAY-175** (SHIPPED) - The apps for Samsung, LG, Apple TV and Android TV offer Standard,
  Night mode and Boost to the accounts that have KV1, which changes the sound on the server.
  Without it they offer none, and play the sound of the file.

### Is transcoding a feature or a last resort?

Status: **AGREED**

**PLAY-16** (AGREED) - Transcode is a tolerated last resort, not a headline feature. KROMA is
built so the original plays, and transcode exists so a title is never unplayable on a client a
person actually owns, not so KROMA can pretend any file suits any screen.

- **PLAY-17** (AGREED) - Transcode is always the lowest rung and is never the default for a
  capable client.
- **PLAY-18** (AGREED) - An admin may **cap or disable** video transcode per server and per
  person ([`accounts/`](../accounts/), [`admin/`](../admin/)). Disabling it means an
  incompatible file reports as unplayable on that client rather than degrading.
- **PLAY-19** (AGREED) - KROMA ships no adaptive multi-bitrate ladder and no bandwidth-based
  auto-transcode. The product's answer to "it won't play" is "use a client that direct-plays
  it", and the honest message below says exactly that.
- **PLAY-172** (SHIPPED) - A person can ask for a smaller picture while they watch, 1080p or
  720p, out of those below the picture of the file. It holds for that title only, goes on from
  the second they were at, and every title opens on the picture of its file.

## What is never done silently

Status: **SHIPPED** in part; each requirement carries its own.

**PLAY-20** (SHIPPED) - Any rung below direct play is a compromise, and the client always shows
which one is active before or at the moment playback starts, as a small honest badge rather
than a buried log line.

- **PLAY-21** (AGREED) - **Video transcode** and **subtitle burn-in** are shown as *reduced
  quality* with the reason, meaning codec, resolution, HDR or subtitle. These change the picture
  and are the loudest. Neither rung is reachable on a browser-backed surface today, which refuses
  a codec it cannot decode rather than asking for a re-encode, so this is the half still waiting
  on the surfaces that can reach it.
- **PLAY-22** (SHIPPED) - **Audio downmix** and **audio transcode** are shown as *audio
  adjusted*, naming the codec that was re-encoded.
- **PLAY-23** (SHIPPED) - **Remux** is shown as *repackaged*. Quality is untouched, so this is
  informational rather than a warning.
- **PLAY-24** (SHIPPED) - Direct play shows nothing. The absence of a notice *is* the signal
  that the file is pristine.

**PLAY-25** (AGREED) - KROMA never re-encodes video to save bandwidth unless the device
profile forces it.

**PLAY-26** (AGREED) - KROMA never tone-maps HDR without saying so.

**PLAY-27** (AGREED) - KROMA never burns in subtitles the person did not ask to see.

**PLAY-28** (AGREED) - When the only playable path is one a person or an admin has disabled,
playback fails loudly rather than falling further down the ladder.

## Seeking

Status: **SHIPPED** under direct play and remux, **AGREED** under transcode.

- **PLAY-29** (SHIPPED) - Under **direct play and remux**, seeking is instant and exact. The
  client issues a range request against a fully-known file, so any position is reachable
  immediately, scrubbing included.
- **PLAY-30** (AGREED) - Under **transcode**, the stream is produced live from a play position,
  so a seek outside the buffered window **re-anchors** the transcode at the target and resumes
  there. That costs a short re-buffer, and a backward seek is as expensive as a forward one.
- **PLAY-31** (AGREED) - KROMA anchors at the requested position rather than pre-producing the
  whole file, so a person who jumps around pays a small pause each time instead of waiting once
  for a full encode.
- **PLAY-32** (AGREED) - Seeking accuracy is never silently coarsened. A transcoded seek lands
  on the requested frame's keyframe, not a rounded chapter.

## Chapters

Status: **SHIPPED**

A title whose file marks chapters shows them the way a video site does. The viewer sees
which chapter is playing, where the next one starts, and can jump to one by its name.

**PLAY-63** (SHIPPED) - When a title's file marks two chapters or more, the progress bar is cut
where each one starts, on every surface.

**PLAY-64** (SHIPPED) - Hovering or scrubbing the bar names the chapter at that point, above the
time it previews. On the web and on a television, that chapter's part of the bar grows thicker.

**PLAY-65** (SHIPPED) - A chapter the file leaves unnamed, or names only with a number or a
timestamp, is called *Chapitre N* in the viewer's language, N being its place in the film.

**PLAY-66** (SHIPPED) - The intro and the credits are named as such and drawn in their own tint
on the bar, whether the file's chapters say so or KROMA found them.

**PLAY-67** (SHIPPED) - A title whose file marks fewer than two chapters has its bar cut only
where the intro and the credits start and end, and offers no chapter list.

**PLAY-68** (SHIPPED) - On the web and on a television, the player's settings list every
chapter with the frame it opens on and the time it starts at, the one playing marked.

**PLAY-69** (SHIPPED) - Picking a chapter in that list plays from its start and closes the
settings.

**PLAY-70** (SHIPPED) - Where there is a pointer, the chapter's name next to the time opens the
same list.

**PLAY-71** (SHIPPED) - Chapters show for files that were in the library before KROMA read
them, without a rescan.

## Skipping the intro

Status: **SHIPPED**

An episode's title sequence is the same every week, so the player offers to jump past it. The
offer is only worth having when it lands on the title sequence and nowhere else: skipping the
recap or the first scene by mistake costs the viewer the story.

**PLAY-72** (SHIPPED) - While an episode plays inside its intro, the player offers *Skip intro*.
Taking the offer plays from the intro's end. On a television the offer takes the focus as it
appears, so OK skips.

**PLAY-73** (SHIPPED) - The intro is the title sequence an episode shares with the other
episodes of its season, at whatever point its cold open places it.

**PLAY-74** (SHIPPED) - A chapter the file names as the intro or the opening is the intro only
when the episode shares no title sequence with its season. Where it does, the shared sequence
sets where the intro starts and ends, since a chapter is often cut a scene early or late.

**PLAY-75** (SHIPPED) - A recap is never the intro. A chapter named *Recap*, *Previously on*,
*Précédemment* or *Résumé* is not offered as one.

**PLAY-76** (SHIPPED) - A title sequence cut to a different length in some episodes, or with
other sound over part of it, is found whole in each episode.

**PLAY-77** (SHIPPED) - The intro is looked for in the first third of an episode, up to fifteen
minutes in.

**PLAY-78** (SHIPPED) - An episode alone in its season on disk, or whose title sequence runs
under fifteen seconds, has no intro to skip unless its file names one.

## Who and what is on screen

Status: **AGREED**

"Who is that?" and "what is this song?" are the two questions a viewer asks most while
watching. The player answers them for the moment on screen, and playback goes on from where it
was. The facts other servers share about a title can fill in what this server could not find
([`shared-facts.md`](../library/shared-facts.md)).

**PLAY-79** (AGREED) - On pause, and on request while playing, the player lists the cast members
on screen at that moment: their photo, their name and the part they play. When it recognises
nobody, it says so rather than showing an empty list.

**PLAY-80** (AGREED) - Picking a cast member opens their page. Coming back plays on from where the
title was.

**PLAY-81** (AGREED) - The song playing at that moment is named, with its artist, when KROMA
knows it.

**PLAY-82** (AGREED) - A cast member is named only when the server is sure. A face it cannot
place is left out rather than guessed, because a wrong name is worse than none. How sure is
sure enough is set on a measured sample of the library before this ships.

**PLAY-83** (AGREED) - Faces are recognised only once an admin turns recognition on, and only on
the server, against the cast photos it already holds.

**PLAY-86** (AGREED) - No frame, and nothing computed from a face, ever leaves the server. Only
which cast member is on screen, and when, may be shared (LIB-112).

**PLAY-84** (AGREED) - The server recognises a song by itself, from its sound, among those of the
film's own soundtrack albums. It knows them from a public list of every film's albums, downloaded
whole and the same for every server. No sound and no title leaves the server, and there is
nothing to pay and no account to open.

**PLAY-85** (AGREED) - The server reads a title for its cast and songs in the background, and
pauses while anyone is watching.

## Resume and continue watching

Status: **SHIPPED**, with the reconciliation rules **AGREED**.

**PLAY-33** (SHIPPED) - Progress is **per person, per media version**, stored on the server. It
is the server's watch state, not a device's ([`accounts/`](../accounts/)), so any client the
person signs into sees the same resume point.

**PLAY-34** (SHIPPED) - The playing client reports position on a steady heartbeat while
playing, on pause, and on stop, so a crash loses at most one heartbeat interval.

**PLAY-53** (AGREED) - A settled seek also reports, so jumping and then losing the client does
not roll the position back to the last heartbeat.

**PLAY-35** (AGREED) - The write is idempotent on the person, the version, the position and
the wall-clock time, so a replayed or offline-queued report cannot move progress backwards.

**PLAY-36** (SHIPPED) - Reopening a title in progress offers *Resume* from the stored position
and *Play from start*, with resume the default. The stored position is the reported one, not a
rounded chapter.

**PLAY-169** (SHIPPED) - On a phone, a title opens on the audio track and the subtitle the person
last picked in it, or in any episode of its series, even after the app was closed. Their account's
languages decide for a title they never picked in.

**PLAY-37** (SHIPPED) - A title is **watched** at a credits or end marker where the media has
one, and otherwise at the **watched threshold**: a share of the runtime an admin sets, 90% by
default, the figure Plex, Jellyfin and Kodi ship with.

The marker is the real signal and the percentage is only the fallback for media without one.
Requiring 100% would strand finished titles in the row forever. Going the other way, a loose
threshold marks a long film watched while twenty minutes are left, which is why the choice stops
at 75%.

**PLAY-38** (SHIPPED) - At the watched threshold, continue-watching drops the title and, for
episodic content, surfaces the next episode instead.

**PLAY-39** (AGREED) - Between the resume threshold and the watched threshold, progress is
retained and the title stays in continue-watching.

**PLAY-61** (SHIPPED) - A position short of the **resume threshold** does not resume: the title
plays from the start and stays out of continue-watching, as if it had never been opened. The
threshold is a share of the runtime an admin sets, 5% by default as in Jellyfin, and the first
15 seconds never count whatever it is set to.

A person who opens a film and leaves after the opening logos has not started it. Offering to
resume it, and keeping it in the row, is the clutter this threshold removes.

**PLAY-62** (SHIPPED) - Both thresholds judge the stored position each time it is read, so
changing one moves titles in or out of continue-watching at once, and no stored position is
lost to a setting.

**PLAY-40** (AGREED) - Starting a watched title again resets it to unwatched and clears the
stored position.

**PLAY-41** (SHIPPED) - A device watching offline queues its unsent progress reports and, on
reconnect, flushes the queue with every report stamped with the wall-clock time the person was
actually at that position
([`../architecture/mobile-offline-system-storage.md`](../../architecture/mobile-offline-system-storage.md)).

### Who wins when two devices disagree?

Status: **AGREED**

**PLAY-42** (AGREED) - When queued reports from two offline sessions land for the same person
and version, KROMA keeps the **furthest position reached**, not the report that arrived or was
stamped last. Watch progress is monotonic in intent: a person who watched to 0:55 on a plane
and to 0:20 on a phone has *seen* up to 0:55, and last-writer-wins would rewind them because
that sync happened to flush second.

**PLAY-43** (AGREED) - An explicit **reset to start**, from finishing a title or choosing
"play from start", is an intent rather than a position, and always wins over a stale higher
position.

**PLAY-44** (AGREED) - If either device crossed the watched threshold, the title is watched.

## Multiple clients at once

Status: **AGREED**

**PLAY-45** (AGREED) - One account may play on several clients at once. KROMA enforces no
concurrent-stream limit as a product rule, though an admin may cap server load
([`admin/`](../admin/)).

**PLAY-46** (AGREED) - Each playing client is an independent session with its own fallback
decision, so the same title may direct-play on a phone and transcode on a television at the
same moment. The decision is per device, not per title.

**PLAY-47** (AGREED) - Sessions interleave into one continue-watching state under the
furthest-position rule, so two devices on the same title do not fight; they both advance it.

**PLAY-48** (AGREED) - Outside watching together (PLAY-137), KROMA does not hand off an active
session between devices as a first-class gesture. A person resumes on the second device from shared progress, which
achieves the same end without a pairing dance.

Several people watching the same title at the same moment, each on their own device, is
[`together.md`](together.md).

## Failure

Status: **SHIPPED** in part; each requirement carries its own.

**PLAY-49** (AGREED) - When a stream dies mid-playback, whether the network drops, a transcode
process fails or the source file becomes unreadable, the client shows a plain, specific message
and keeps the last known position, so the person resumes exactly where they were rather than
from the start.

- **PLAY-50** (AGREED) - A **transient** failure, a network drop or a brief server hiccup, is
  retried quietly for a few seconds behind the scrubber before anything surfaces. Most recover
  invisibly.
- **PLAY-51** (SHIPPED) - A **fatal** failure, a source gone, a transcode that cannot start, or
  a path a policy has disabled, stops playback with a reason, either *This file can't be played
  on this device* or *This title is no longer available*, never a raw error code.

### When the television can't play what the phone can

Status: **AGREED**

**PLAY-52** (SHIPPED) - When a television's older decoder cannot play a file a modern phone
can, and the server is configured not to transcode it, the television names the device as the
cause, points at a surface that does play it, and names the one lever that would fix it. It
never blames the person and never implies the file is broken.

> **Can't play this here.** This TV can't decode this file. It plays fine on the KROMA phone and
> web apps, or ask the server owner to enable conversion for this device.

The file is fine; this screen just cannot decode it.

## Trailers

Status: **SHIPPED**

A title's trailer plays in KROMA's own player, on every surface, whether or not the library
holds the title. Trailers come from the videos TMDB lists for a title; fetching one is the job
of an optional module, so a server without it shows no trailer button rather than a broken one.

**PLAY-54** (SHIPPED) - A detail page offers a trailer button only when the server can play the
title's trailer. A title with no trailer, a server with no trailer module, or a title with no
TMDB match shows no button.

**PLAY-55** (SHIPPED) - The trailer offered is the best one for the viewer's language: spoken in
it first, then subtitled in it, then the title's original language, then any other. The viewer's
language is their preferred audio language, else the language their app runs in.

**PLAY-56** (SHIPPED) - The button says when the trailer is not spoken in the viewer's language:
*Bande-annonce (VOST)* for one subtitled in it, *Bande-annonce (VO)* for neither.

**PLAY-57** (SHIPPED) - A trailer never plays an AI-dubbed audio track. It plays the track its
uploader published.

**PLAY-58** (SHIPPED) - The first play of a trailer may wait while the server fetches it, and the
player says so. Every later play starts at once, from the server's own copy, even when the source
has since changed or gone.

**PLAY-59** (SHIPPED) - A trailer saves no progress, marks nothing watched and offers no next
episode. Closing it returns to the page it was opened from.

**PLAY-60** (SHIPPED) - When a trailer cannot be fetched, the player says so plainly. Where the
device can open a browser, it offers to watch the trailer on YouTube instead.
