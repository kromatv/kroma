# Media

Status: **SHIPPED** in part, with the model and the stream truth **SHIPPED**. Per-section and
per-requirement status is called out where it differs.

What a title *is* once KROMA knows about it: the technical truth about its streams. That
truth is the input to every playback decision. If a file direct-plays, it is because its
streams match what a client can render; if it cannot, this is where the reason comes from.

This file owns the *vocabulary* of media: the model, the containers, the codecs, the
stream properties. The per-device capability matrix lives in [`surfaces/`](../surfaces/)
and the decision of what to send lives in [`playback/`](../playback/). Both consume the
terms defined here; neither is redefined here.

## The media model

Status: **SHIPPED** in part; each requirement carries its own.

Five nouns, nested, each the child of the one before:

- **MEDIA-1** (SHIPPED) - **Title.** The work a person searches for: a film, or one episode
  of a series. It is the unit [`library/`](../library/) matches to metadata, and it carries
  no bytes.
- **MEDIA-2** (SHIPPED) - **Edition.** A named cut of a title: theatrical, director's,
  extended, remastered. Different runtimes, different content. A title with one cut has one
  unnamed edition.
- **MEDIA-3** (SHIPPED) - **Media file.** One physical file on disk that realises an edition
  at a given fidelity. An edition may have several: a 1080p file and a 4K file are two media
  files of the same edition, not two titles and not two editions.
- **MEDIA-4** (AGREED) - **Stream.** One track inside a media file, exactly one of video,
  audio or subtitle. A media file has one or more video streams (usually one), zero or more
  audio streams, and zero or more subtitle streams.
- **MEDIA-5** (AGREED) - **Stream properties.** The describable facts about a stream: codec,
  resolution, bit depth, channel layout, language, disposition. These are what a client is
  matched against.

**MEDIA-6** (SHIPPED) - The nesting is strict and total: every stream belongs to exactly one
media file, every media file to exactly one edition, every edition to exactly one title.
Nothing floats.

An edition is **derived** from the cut a file's name carries rather than stored beside it. That
is what makes the nesting total: the mapping from file to edition is a function, so there is no
state to drift and no file that can end up in none. A title whose files name only quality tiers
has exactly one unnamed edition holding all of them, and renaming a file on disk moves it,
because the name is where the cut was always declared.

## Versions of one title

Status: **SHIPPED** in part; each requirement carries its own.. This resolves the open question on multiple versions.

**MEDIA-7** (SHIPPED) - A 1080p file and a 4K file of the same cut are **two media files of
one edition**. They are never modelled as separate titles, and the library never shows a
duplicate. A person picks a title and a cut; the fidelity is chosen for them.

- **MEDIA-8** (SHIPPED) - KROMA ranks a title's media files and keeps a **preferred** one.
  Rank order: resolution, then HDR over SDR, then bit depth, then audio channel count, then
  bitrate. The preferred file is the default source for a play request.
- **MEDIA-9** (AGREED) - The preference is a *default*, not a lock. The model enumerates a
  title's media files and makes them comparable, so a client that cannot render the preferred
  file can be served a lesser file of the same edition instead of falling back to transcoding.
  Which file a client actually receives is [`playback/`](../playback/)'s decision.
- **MEDIA-10** (AGREED) - Editions are surfaced to the person, because they are different
  content; fidelity variants are not, because they are the same content at different quality.
  A person chooses a cut, never a resolution. Editions are enumerated on the wire and shown
  where a person looks at a title's files, and no surface ever offers a resolution. **Choosing
  a cut is the part not built**: `/stream` takes a file id but `/hls` does not, so a picker
  would play the chosen cut unmodified and the default cut whenever a transcode is needed.

## Containers and codecs

Status: **SHIPPED**

**MEDIA-11** (SHIPPED) - First-class means KROMA fully describes the format, preserves it end
to end, and expects direct play wherever a client can render it. Everything else is
*readable* but not privileged.

**MEDIA-12** (SHIPPED) - The first-class containers are **MP4**, **MKV** and **WebM**.

The first-class video codecs, HEVC first:

- **MEDIA-13** (SHIPPED) - **HEVC / H.265** is the priority codec. 8-bit and 10-bit, SDR and
  HDR, are all first-class.
- **MEDIA-14** (SHIPPED) - **H.264 / AVC** is the universal floor, assumed playable
  everywhere.
- **MEDIA-15** (SHIPPED) - **AV1** is first-class media truth whatever the client generation,
  so a capable client direct-plays it.
- **MEDIA-16** (SHIPPED) - **VP9** is first-class within WebM, chiefly for the browser
  surface.

**MEDIA-17** (SHIPPED) - A codec being first-class states how *KROMA* handles it, never that a
particular device renders it. That is the matrix in [`surfaces/`](../surfaces/).

First-class audio and subtitle codecs are named in their sections below.

## Bit depth and HDR

Status: **SHIPPED** in part; each requirement carries its own.

**MEDIA-18** (AGREED) - HDR is preserved end to end or it is not offered. KROMA never
silently flattens HDR to SDR, and a tone-mapped picture is surfaced as the compromise it is
by [`playback/`](../playback/).

Matching a client against a variant is only a refusal where the variant has no picture of
its own to fall back on. HDR10+ and HLG degrade cleanly, and so do Dolby Vision profiles 8
and 9, whose base layer is a valid HDR10 or HLG picture: a device that cannot read the
dynamic metadata still draws the film. Profiles 5 and 7 have no such base layer, so a device
with no Dolby Vision decoder draws them in the wrong colours, and those are refused.

- **MEDIA-19** (SHIPPED) - **Bit depth.** 8-bit and 10-bit are first-class, and 10-bit is
  retained as a property of the video stream rather than rounded away in the model.
- **MEDIA-20** (AGREED) - KROMA distinguishes **HDR10**, **HDR10+**, **Dolby Vision** and
  **HLG** as separate properties, because each has distinct client support, and it records
  Dolby Vision's profile, because a profile a client cannot decode is not the same as one it
  can. Three of the four are recorded, with the profile: **HDR10+ is the part not built**,
  because its metadata is per-frame and a probe reads headers, so a file carrying it is
  recorded as the HDR10 it also is.
- **MEDIA-21** (SHIPPED) - Colour primaries, transfer characteristics and matrix coefficients
  travel with the video stream, and a client is matched against the exact HDR variant rather
  than a generic "HDR" flag.
- **MEDIA-22** (AGREED) - Where dynamic metadata, HDR10+ or Dolby Vision, cannot be carried
  to a client, the base HDR10 layer is preserved rather than HDR discarded entirely. It is a
  fallback [`playback/`](../playback/) makes visible.

## Audio

Status: **SHIPPED** in part; each requirement carries its own.

**MEDIA-23** (AGREED) - The first-class audio codecs are **AAC**, **AC-3** and **E-AC-3**
(Dolby Digital and Plus), **TrueHD**, **DTS** and **DTS-HD**, **FLAC** and **Opus**. Only the
first three and Opus are handled first-class today; the rest are the part still AGREED.

**MEDIA-24** (AGREED) - An audio stream's **channel layout**, stereo, 5.1, 7.1 or Atmos
objects, is a first-class property.

- **MEDIA-25** (SHIPPED) - **Passthrough** is the default for multichannel and lossless audio:
  the bitstream reaches a device or receiver that can decode it untouched. This is direct play
  for audio and is always preferred.
- **MEDIA-26** (AGREED) - **Downmixing** to stereo happens only when the target cannot render
  the source layout, only as an explicit fallback, and never silently. A downmix is a
  channel-count reduction and therefore a compromise; the original stream is retained
  unchanged as the source, and telling the person is [`playback/`](../playback/)'s job.
- **MEDIA-27** (SHIPPED) - Multiple audio streams, languages and commentary alike, are all
  enumerated and selectable. The default follows the file's own disposition flags, then the
  profile's language preference.

**MEDIA-47** (AGREED) - An audio stream carries the region of its language when the file says
so: from its language tag in any language (`fr-CA`, `pt-BR`), else from words of its title
that name a French dub or a country (VFQ, Québécois or Canada for `CA`; VFF, TrueFrench or
France for `FR`; Belgique for `BE`; Suisse for `CH`). A stream that says neither is its
language with no region. The quality rules read it
([`../modules/acquisition.md`](../modules/acquisition.md)).

## Subtitles

Status: **AGREED**

**MEDIA-28** (AGREED) - A subtitle stream is either **embedded**, a track inside the media
file, or **sidecar**, a separate file the library associates with it. Both are first-class
and both enumerate the same way once known.

- **MEDIA-29** (AGREED) - The first-class subtitle formats are **SRT**, **WebVTT** and
  **ASS/SSA** as text, **PGS** and **VobSub** as images. Text is the default because it
  overlays without touching the video; image subtitles are heavier and sometimes force a
  compromise.
- **MEDIA-65** (SHIPPED) - The image subtitles of a Blu-ray or a DVD are drawn over the film by
  the player, where the disc puts them and above its controls, for the accounts that have KV1
  ([`playback/`](../playback/)) and a file it can read. The video is not touched. A download
  brings those in the person's languages with it. Everyone else sees such a track in the list
  and cannot choose it.
- **MEDIA-30** (AGREED) - The **forced** disposition, only the foreign-language lines a
  viewer needs, and the **SDH** disposition, for the deaf and hard of hearing, are recorded
  and honoured as distinct properties. A person picking forced gets forced, not full.
- **MEDIA-31** (AGREED) - **Burning in**, rendering a subtitle permanently into the video, is
  a last resort used only when a subtitle cannot reach the target as a selectable overlay. It
  is never the default and never silent, the original subtitle stream is always preserved, and
  the burn is a derived output rather than a replacement. *When* it happens is
  [`playback/`](../playback/).

## Artwork and images

Status: **SHIPPED** in part; each requirement carries its own.

**MEDIA-32** (SHIPPED) - Every title carries a **poster**, a **backdrop**, a **logo** and, per
episode, a **thumb**. These are media too, and are treated with the same discipline.

- **MEDIA-33** (SHIPPED) - Image sources rank by how deliberate they are: a person's
  explicit choice, then a sidecar file next to the media, then a picture embedded in the
  media file, then one fetched by the [`library/`](../library/) metadata refresh. A local
  image outranks a fetched one.
- **MEDIA-48** (SHIPPED) - The poster kept beside a title's files comes before a fetched
  one, and stands in for it when there is none. For a film, that is a picture named after
  one of its video files, alone or followed by `-poster`, or one named `poster`, `folder`,
  `cover`, `default` or `movie` in a folder that holds no other title's video. For a show,
  it is one named `poster`, `folder`, `cover`, `default` or `show` in the show's folder, the
  one above its season folders, when that folder holds no other show's episode. The picture
  is JPEG, PNG or WebP, its name is read without regard to case, and one KROMA cannot read
  is passed over.
- **MEDIA-49** (SHIPPED) - The backdrop kept beside a matched title's files comes before a
  fetched one. For a film, that is a picture named after one of its video files followed by
  `-backdrop`, `-fanart`, `-background` or `-art`, or one named `backdrop`, `fanart`,
  `background` or `art` in a folder that holds no other title's video. For a show, it is
  one of those four names in the show's folder, under the same rule as its poster
  (MEDIA-48).
- **MEDIA-50** (SHIPPED) - A person who manages the library can upload a poster for a film
  or a show, and a backdrop for a matched one. Each comes before the picture kept beside the
  title's files and the fetched one, until the person removes it. A metadata refresh keeps it
  (LIB-44), and a backup carries it.
- **MEDIA-51** (SHIPPED) - The logo kept beside a matched title's files, the title's name
  drawn as a picture, comes before a fetched one. For a film, that is a picture named after
  one of its video files followed by `-logo` or `-clearlogo`, or one named `logo` or
  `clearlogo` in a folder that holds no other title's video. For a show, it is one of those
  two names in the show's folder, under the same rule as its poster (MEDIA-48).
- **MEDIA-52** (SHIPPED) - The thumbnail kept beside an episode's file comes before the
  fetched still, and stands in for it when there is none, even on an episode KROMA did not
  recognize. It is a picture named after the episode's video file followed by `-thumb`, or
  named after it alone, with the poster's formats and case rule (MEDIA-48).
- **MEDIA-53** (SHIPPED) - A show's page draws its seasons as a row of posters, the one on
  screen picked. A season's poster is the one kept beside its files, else the one fetched for
  it in the reader's language (LIB-82), else the show's. The one beside its files is a
  picture named `poster`, `folder`, `cover`, `default` or after the season, `Season01`, in
  the season's folder when it holds no other season's episode, else one named
  `season01-poster` in the show's folder (MEDIA-48), with `season-specials-poster` for the
  specials.
- **MEDIA-54** (SHIPPED) - A person who manages the library can upload a logo for a matched
  film or show, as for its poster and its backdrop (MEDIA-50). It comes before the logo kept
  beside the title's files (MEDIA-51) and the fetched one until the person removes it, and a
  metadata refresh keeps it.
- **MEDIA-66** (SHIPPED) - A title's logo reads on the page it stands on. What is too dark for
  a dark page is shown white, or in a lighter tone of its own colour, and what is too light for a
  light page the other way round. The parts that already read stay as their maker drew them, a
  white patch inside a coloured letter too. A silver or gold logo on a light page gets darker as
  one, never one letter and not the next, a yellow one turns gold there, not olive, and a thin
  dark edge keeps both readable over any picture.
- **MEDIA-55** (SHIPPED) - A person who manages the library can upload a thumbnail for an
  episode from its row on the show's page. It comes before the thumbnail kept beside the
  episode's file (MEDIA-52) and the fetched still, even on an episode KROMA did not
  recognize, until the person removes it, and a metadata refresh keeps it.
- **MEDIA-56** (SHIPPED) - A person who manages the library can upload a poster for a season
  with an episode on disk, from the show's page. It comes before the poster kept beside the
  season's files and the fetched one (MEDIA-53) until the person removes it, and a metadata
  refresh keeps it.
- **MEDIA-57** (SHIPPED) - Each picture a person who manages the library can upload
  (MEDIA-50, MEDIA-54, MEDIA-55, MEDIA-56) can instead be taken from the address of an image
  on the internet. KROMA fetches it once and keeps it as if it was uploaded, and never fetches
  an address on the server's own machine or network.
- **MEDIA-58** (SHIPPED) - A picture embedded in a film's video file, a Matroska attachment
  or an MP4 cover, comes after the one kept beside its files and before a fetched one
  (MEDIA-33). Its poster stands in on a film KROMA did not recognize, and its backdrop and
  logo show on a recognized one, as for the pictures beside the files (MEDIA-48, MEDIA-49,
  MEDIA-51). The poster is one named `poster`, `folder`, `cover`, `default`, `movie` or
  `show` that is not wider than tall, else another one not wider than tall whose name gives
  it no other role. The backdrop is one named `backdrop`, `fanart`, `background` or `art`
  that is wider than tall, and the logo one named `logo` or `clearlogo`. A name is read
  without its extension or regard to case, and a picture under 400 pixels on its longer
  side is passed over.
- **MEDIA-59** (SHIPPED) - A picture embedded in an episode's video file that is wider than
  tall and not a logo is its thumbnail, `thumb` first, under the same rank as a film's
  (MEDIA-58), even on an episode KROMA did not recognize.
- **MEDIA-60** (SHIPPED) - A picture embedded in a video file is read and kept when the file
  is probed, so showing it reads the video again only once its kept copy was cleared. A
  library probed before embedded pictures were read has them read once, in the background,
  one file at a time.
- **MEDIA-61** (SHIPPED) - A person who manages the library sees, for each picture they can
  upload (MEDIA-50, MEDIA-54, MEDIA-55, MEDIA-56), the one the title shows now, whether they
  chose it, and every picture TMDB has for it, with its size and the language of its text.
  They choose one with a single press, and it is kept as if it was uploaded. A poster or a
  logo in the reader's language comes first, and so does a backdrop or a thumbnail with no
  text. A title KROMA did not recognize has none to offer.
- **MEDIA-62** (SHIPPED) - A series can have a **banner**, a picture about five times as
  wide as it is tall, drawn over the list of its episodes. A season's own banner replaces it
  for that season. A series with neither is drawn as before, and a film has none.
- **MEDIA-63** (SHIPPED) - The banner of a show is a picture named `banner` in the show's
  folder, under the same rule as its poster (MEDIA-48), even on a show KROMA did not
  recognize. A season's is one named `banner` or `season01-banner` in the season's folder
  when it holds no other season's episode, else one named `season01-banner` in the show's
  folder, with `season-specials-banner` for the specials.
- **MEDIA-64** (SHIPPED) - A person who manages the library can upload a banner for a show,
  or for a season with an episode on disk, or take it from a link (MEDIA-57). It comes before
  the one kept beside the files until the person removes it, and a metadata refresh keeps it.
  TMDB has no banners, so none is offered.
- **MEDIA-34** (AGREED) - KROMA derives a fixed set of sizes per image, a small grid
  thumbnail through a full-bleed backdrop, so a client requests a size and never the original.
  The original is retained as the master.
- **MEDIA-35** (AGREED) - Derived sizes are cached and served without re-deriving, and a
  source image changing invalidates its own derivatives and nothing else.
- **MEDIA-36** (AGREED) - Artwork is never a reason a title fails to appear. A title with no
  image shows a typed placeholder, never a broken one.

## Probing and trust

Status: **SHIPPED** in part; each requirement carries its own.. This resolves the open question on probe trust.

**MEDIA-37** (SHIPPED) - KROMA learns a file's streams by **probing** it once, when the
library first sees it, and **trusts that probe** for playback decisions. Re-probing on every
play would tax the server for a fact that rarely changes.

A probe answers in one of three ways, and they are not the same answer. A file it
described is described. A file it opened and refused is unreadable (MEDIA-45), and its
reason is kept. A probe that could not run at all, no ffprobe on the box or output KROMA
could not parse, is neither: nothing has been learned about the file, so the container
extension stands in for the video codec until something can look properly.

- **MEDIA-38** (AGREED) - A probe is the authoritative stream truth until the file's bytes
  change, meaning its size or modification time, which invalidates the probe and schedules a
  re-probe.
- **MEDIA-39** (AGREED) - When a direct play fails in a way that implicates the stream
  description, such as a codec the probe named but the client could not initialise, KROMA
  re-probes that file once and records the corrected truth, so the same failure does not
  recur. A failure that implicates the network or the disk instead does not trigger a
  re-probe.
- **MEDIA-40** (AGREED) - Trust is per-file and durable: a corrected probe is written back,
  not held in memory for one session.

## Files KROMA can read but not fully describe

Status: **SHIPPED** in part; each requirement carries its own. This resolves the
"read but not describe" must-answer.

The fault is recorded against the **media file**, not against the title, and travels
with the title because a file list travels with it. A title with one good copy and one
truncated copy is not a broken title: the good copy represents it, and the broken one
shows its reason where a person is looking at files. The reason is the probe's own
words, which is why it is not a translated string.

**MEDIA-41** (AGREED) - A file whose container opens and whose streams enumerate, but which
carries a stream KROMA cannot fully describe, an unknown codec or absent or contradictory
metadata, is **partially known**. It is never hidden and never silently dropped.

- **MEDIA-42** (AGREED) - The title **appears** in the library with whatever *is* known. A
  single indescribable stream does not disqualify the file, and the describable streams remain
  first-class.
- **MEDIA-43** (AGREED) - The unknown stream is marked **undescribed** and carries its raw
  identifier, so a person and a diagnostician can see exactly what was not understood.
- **MEDIA-44** (SHIPPED) - An undescribed stream is *not direct-playable*, because KROMA will
  not gamble that a client renders what KROMA itself cannot name
  ([`playback/`](../playback/)).
- **MEDIA-45** (SHIPPED) - A file that will not open at all, a truncated or corrupt container,
  is **unreadable**: surfaced as a typed error against the title with the reason, and excluded
  from play until it is re-scanned. It is a visible fault, not an absence.
- **MEDIA-46** (AGREED) - Undescribed and unreadable are distinct states. The first is "we
  see it but cannot vouch for it", the second is "we cannot see it". Both are on record;
  neither is a blank.
