# Facts shared between servers

Status: **DRAFT**

Some of what a server learns about a title costs it a lot to find and is the same on every
copy: where the intro, the recap and the credits lie, which cast member is on screen when, which
song plays when. A server that found them could spare the others the work. A server that could
not find them, such as for an episode alone in its season or a song only a paid service can name,
could still have them.

Every KROMA server promises that no title, file or viewing leaves it
([`../../anonymous-stats.md`](../../anonymous-stats.md), [`../../../PRIVACY.md`](../../../PRIVACY.md)).
Reading the shared facts keeps that promise. Contributing to them is the one exception, and only
an admin can make it (LIB-109). The player's side of cast and songs is
[`playback/`](../playback/README.md#who-and-what-is-on-screen).

## Reading

Status: **DRAFT**

**LIB-105** (DRAFT) - A server can use the bounds other servers found for the intro, the recap
and the credits of a title it holds.

**LIB-117** (DRAFT) - A server can use the cast members other servers found on screen in a
title it holds, and when, and the songs that play in it, and when.

**LIB-106** (DRAFT) - Reading reveals nothing about the library. A server fetches the whole
published set, or a slice that does not single out a title, and looks its own titles up at
home. It never asks for one title.

**LIB-107** (DRAFT) - A server checks a shared fact against its own copy before using it, and
drops one its copy does not confirm. A wrong or hostile fact can never move a skip to the
wrong place.

**LIB-108** (DRAFT) - What a server found in its own files wins over a shared fact, and a shared
fact only fills what the server could not find. A confirmed shared intro is the intro of an
episode that has none of its own, such as one alone in its season (PLAY-78).

## Contributing

Status: **DRAFT**

**LIB-109** (DRAFT) - Contributing is off until an admin turns it on. It has its own switch,
apart from the anonymous statistics, and the switch says plainly that it tells the collector
which titles the server holds.

**LIB-110** (DRAFT) - A contribution names a title only by its public catalogue id, its season
and episode, and its running time.

**LIB-115** (DRAFT) - A contribution never carries a file name, a file hash, a path, an account,
or when anyone watched.

**LIB-116** (DRAFT) - The collector drops the sender's network address on arrival, as the
statistics collector does, and keeps nothing that ties a contribution to the server that sent
it beyond what LIB-113 needs.

**LIB-111** (DRAFT) - For each bound it reports, a contribution carries the audio fingerprint of
at most twenty seconds around it, so another server can find the same point in its own copy,
which may start a few seconds earlier or run at another frame rate.

**LIB-118** (DRAFT) - A contribution carries no recording and no picture. The fingerprint it
carries cannot be turned back into sound.

**LIB-112** (DRAFT) - Nothing about a face is ever contributed, not a picture and not anything
computed from one: only which cast member is on screen, from when to when (PLAY-86).

**LIB-113** (DRAFT) - A fact is published only once at least three servers that are not one
another report it within three seconds of each other.

**LIB-114** (DRAFT) - Turning contributing off stops it at once. Whether what a server already
contributed can be erased depends on how LIB-113 tells servers apart (open questions).

## Open questions

Status: **DRAFT**

- [`anonymous-stats.md`](../../anonymous-stats.md) and [`PRIVACY.md`](../../../PRIVACY.md) must
  name the contributing exception before it ships.
- How "servers that are not one another" is told apart without keeping what identifies them,
  and whether a revocable random token per server is acceptable, which would also make
  erasure possible.
- Whether a fingerprint of a bound can identify one release of a title, and whether that is
  acceptable.
- The licence of the published set, and whether it is a download anyone may take.
- Whether the facts of a film are worth sharing at all, since a film has no sibling to align
  against and its credits are found from the picture.
