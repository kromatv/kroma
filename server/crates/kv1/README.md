# KV1

A film as a player wants it, made in this process when somebody asks for it.
Matroska and MP4 come in, and fragmented MP4 goes out: the picture as it is, the
sound kept, or made into AAC, stereo or 5.1, or into AC-3 5.1. No program is started, and
nothing is written to disk.

| In a film | Read here |
| --- | --- |
| Files | Matroska, WebM, MP4, MOV |
| Pictures | H.264, H.265, AV1, VP9, with their HDR and Dolby Vision |
| Sounds | AAC, AC-3, E-AC-3, DTS, FLAC, Opus, TrueHD |
| Subtitles | SubRip, ASS and WebVTT, those of a Blu-ray and of a DVD |

Anything else is an [`Unread`], said before the first piece, so whoever asks can
turn to another program.

## A film in pieces

A [`Film`] is opened with the tracks of sound a player is given. A [`Showing`] is
that film from one moment on, in pieces of about two seconds, each of which can be
asked for in any order.

```rust
use kv1::{Film, Showing, Unread, Wanted};

fn playlist(film: &std::path::Path, secs: f64) -> Result<String, Unread> {
    let film = Film::open(film, &[(0, Wanted::Kept)])?;
    let showing = film.from(secs)?;
    let first = showing.piece(0)?;
    assert!(first.is_some());
    Ok(Showing::playlist("init.mp4", showing.lasting(), |index| format!("{index}.m4s")))
}
# let made = kroma_testing::temp_dir("readme");
# let playlist = playlist(&kroma_testing::clip(made.path()), 2.0)?;
# assert!(playlist.contains("0.m4s"));
# Ok::<(), Unread>(())
```

A piece is read from its own place in the file, so one from the middle of a film
costs what the first one does. `Wanted::Made(Form::Stereo.into())` makes stereo
AAC of a sound the player has no decoder for, `Form::Room` AAC for six speakers, and
`Form::Cinema` AC-3 for those of a home cinema. It goes on from piece to piece without a seam, and in a
piece asked for out of order it begins as if the one before had been made.

A Matroska file may hold no index, as one that was written while it was watched.
`Film::open` says so with `Unread::Unindexed`, and [`Index::of`] goes through the
film for one: it takes a few bytes of each second, or all of a file whose parts do
not say how long they are. An index is kept with `Index::kept`, and used by
[`Film::open_by`].

## A few passages of it

`Film::passages` gives [`Passages`] of a film as if they were a short film of their
own, for a preview of it. Its clock goes on from one to the next, the pictures that
would lean on what was left out are gone, and one decoder draws them all. Each begins
and ends near where it is asked to, rather in a pause than in the middle of a word, and
on one of the film's own cuts where there is one. Nothing is kept of it anywhere: a
piece is read and made when a player asks for it.

Sound that is made goes on for a moment under the next passage. `Wanted::Blended` keeps
AAC that is not read here, and can only have it stop at each cut.

```rust
use kv1::{Film, Showing, Unread, Wanted};

fn preview(film: &std::path::Path) -> Result<String, Unread> {
    let film = Film::open(film, &[(0, Wanted::Kept)])?;
    let passages = film.passages([1.0, 3.0], 1.0)?;
    let playlist = Showing::playlist("init.mp4", passages.lasting(), |index| format!("{index}.m4s"));
    Ok(playlist + "#EXT-X-ENDLIST\n")
}
# let made = kroma_testing::temp_dir("readme");
# assert!(preview(&kroma_testing::clip(made.path()))?.contains("0.m4s"));
# Ok::<(), Unread>(())
```

## A film as one file

A [`Whole`] is the file a device keeps of a film. How long it is is known before
any of it is read, where the film says what its tracks come to, and any part of it
is made again byte for byte, so a download stopped in the middle goes on from
there.

```rust
use kv1::{Film, Text, Unread, Wanted, Whole};

fn rest(film: &std::path::Path, at: u64) -> Result<Vec<u8>, Unread> {
    let film = Film::open(film, &[(0, Wanted::Kept)])?;
    let whole = Whole::new(film, vec![Text::default()], &[]);
    let (mut parts, before) = whole.from(at)?;
    let mut bytes = Vec::new();
    while let Some(part) = parts.read()? {
        bytes.extend(part.made());
    }
    bytes.extend(whole.end()?);
    assert_eq!(whole.bytes(), Some(at + bytes.len() as u64 - before));
    Ok(bytes.split_off(before as usize))
}
# let made = kroma_testing::temp_dir("readme");
# let film = kroma_testing::clip(made.path());
# assert_eq!(rest(&film, 9000)?, rest(&film, 0)?[9000..]);
# Ok::<(), Unread>(())
```

### With a smaller picture

`Whole::smaller` is the same file for an H.264 or H.265 film that is to take less
room. Each of its parts can then be made smaller on the way, with `Part::shrink`, or
go as it is: a player reads both in one file. The picture is not decoded for it, which
[KV1 shrink](../kv1-shrink/README.md) explains, and with how much effort. One that goes as it is while those
before it are still being made can be `Part::set_aside`, which makes its sound and gives
back the memory of its pictures.

```rust
use kv1::{Effort, Film, Room, Unread, Wanted, Whole};

fn smaller(film: &std::path::Path) -> Result<Option<Vec<u8>>, Unread> {
    let film = Film::open(film, &[(0, Wanted::Kept)])?;
    let Some(whole) = Whole::smaller(film, Vec::new()) else {
        return Ok(None);
    };
    let (mut parts, _) = whole.from(0)?;
    let (mut bytes, mut room) = (Vec::new(), Room::default());
    while let Some(mut part) = parts.read()? {
        part.shrink(&mut room, Effort::More);
        bytes.extend(part.made());
    }
    bytes.extend(whole.end()?);
    Ok(Some(bytes))
}
# let made = kroma_testing::temp_dir("readme");
# assert!(smaller(&kroma_testing::clip(made.path()))?.is_some());
# Ok::<(), Unread>(())
```

### With scenes drawn by another program

A video chip encodes H.264 at little cost and may not know H.265. `Whole::smaller_or_redrawn`
is the file for an H.265 film some of whose parts the chip draws again: one track with two
formats, which Apple's player plays without a stop and most others refuse. The chip's program
writes an MP4 cut in fragments, whose pictures are decoded in the order they are shown in
([`Redrawn`]). A [`Seam`] puts the parts together, and looks after the pictures at each join,
which lean on both sides of it. A part whose pictures were not drawn, or not all of them, stays
as the film has it.

## Its subtitles

[`Captions`] goes from one subtitle to the next by the index of the file, and
reads a few kilobytes of a film of many gigabytes. [`subtitles`] makes WebVTT and
PNG files of what it finds.

```rust
use std::ops::ControlFlow;

use kv1::subtitles::{Script, Vtt};
use kv1::{Captions, Unread};

fn vtt(film: &std::path::Path, track: usize) -> Result<Option<String>, Unread> {
    let captions = Captions::open(film)?;
    let codec = captions.codecs().nth(track).unwrap_or_default().to_owned();
    let Some(script) = Script::of(&codec, captions.config(track)) else {
        return Ok(None);
    };
    let mut vtt = Vtt::default();
    captions.read(&[track], 0..i64::MAX, |caption| {
        vtt.add((caption.from, caption.until), script.said(&caption.bytes));
        ControlFlow::Continue(())
    })?;
    Ok(vtt.finish())
}
```

## Some of its pictures

[`Stills`] is a short film of the pictures shown at the moments it is asked for,
each the last there that stands alone. One decoder reads them all, and none of
what lies between them. KROMA draws the sheet shown above the seek bar from it, and
looks for the end credits of a film in it.

An H.264 picture is often no beginning for a decoder: those shown just before it lean
on it as well as on what came earlier, as on most discs, and a decoder that is given
only such pictures loses nearly all of them. The heads of its slices are written
again as those of a picture that begins a film, and what they draw is copied as it
is, so each comes out as it does in the film, bit for bit. Pictures sent by halves,
and films drawn a strip at a time, have no such picture:
[`Stills::are_a_film`] says so.

```rust
use kv1::{Film, Unread};

fn shown_at(moments: &[f64], film: &std::path::Path) -> Result<Vec<u8>, Unread> {
    let stills = Film::open(film, &[])?.stills(moments.iter().copied());
    let mut short = stills.init();
    for index in 0..stills.len() {
        short.extend(stills.still(index)?.unwrap_or_default());
    }
    Ok(short)
}
```

## How loud it is

[`Film::loudness`] goes through a film once and tells how loud its sound is, as
EBU R 128 does: all of it, the voices in the middle, how far quiet parts are from
loud ones, and the loudest it comes to. KROMA plays films at one level with it.

```rust
use kv1::{Film, Form, Unread};

fn loud(film: &std::path::Path) -> Result<Option<f64>, Unread> {
    let film = Film::open(film, &[(0, Form::Stereo.into())])?;
    Ok(film.loudness(|| true)?.map(|loudness| loudness.all))
}
```

## What it sounds like

[`Film::listen`] gives the sound of a film from any moment on, as two speakers play
it. KROMA hears with it where the episodes of a season play the same theme, and
offers to skip that.

```rust
use kv1::{Film, Form, Unread};

fn loudest_of_a_minute(film: &std::path::Path, from: f64) -> Result<u16, Unread> {
    let film = Film::open(film, &[(0, Form::Stereo.into())])?;
    let mut loudest = 0;
    if let Some(listening) = film.listen(from) {
        let mut left = 60 * listening.rate() as usize * 2;
        listening.tell(|sound| {
            let louder = sound.iter().map(|sample| sample.unsigned_abs()).max();
            loudest = loudest.max(louder.unwrap_or(0));
            left = left.saturating_sub(sound.len());
            left > 0
        })?;
    }
    Ok(loudest)
}
```

[`Film::speech`] gives it on one speaker, at any rate, for a program that writes down
what is said. What is heard at a moment of the film is at that moment of the sound:
where the film has no sound for a while, there is silence.

```rust
use kv1::{Film, Form, Unread};

fn for_subtitles(film: &std::path::Path) -> Result<Vec<f32>, Unread> {
    let film = Film::open(film, &[(0, Form::Stereo.into())])?;
    let mut heard = Vec::new();
    if let Some(speech) = film.speech(16_000) {
        speech.tell(|sound| {
            heard.extend_from_slice(sound);
            true
        })?;
    }
    Ok(heard)
}
```

## Damaged files

A file that says something wrong of itself is refused, or read as far as it can
be. It stops nothing: `tests/films/damaged.rs` changes bytes where a film tells
what it holds, and cuts films anywhere. A longer run, with other damage:

```sh
KV1_DAMAGED=5000 KV1_CHANCE=77 cargo test --release -p kv1 --test films damaged
```

## What it costs

`cargo bench -p kv1` measures every part beside what ffmpeg takes for the same
work, and prints this:

A film of 2 minutes, 233 MB, on an Intel Xeon at 2.3 GHz. Milliseconds of
processor, then megabytes of memory. ffmpeg is 6.1.1, by its own count, which
leaves out what it takes to start.

| Work | Here | ffmpeg | Less processor | Read here |
| --- | ---: | ---: | ---: | ---: |
| The first piece of a film | 4.6 ms, 11 MB | 6.0 ms, 55 MB | 1.3 times | 4.9 MB |
| A piece from the middle | 5.1 ms, 11 MB | 13 ms, 56 MB | 2.5 times | 4.9 MB |
| A whole film in pieces | 86 ms, 18 MB | 376 ms, 59 MB | 4.4 times | 235.4 MB |
| A whole film as one file | 92 ms, 15 MB | 283 ms, 51 MB | 3.1 times | 237.2 MB |
| Its Dolby Digital Plus sound made AAC | 392 ms, 19 MB | 2737 ms, 63 MB | 7.0 times | 235.4 MB |
| Its Dolby Digital sound made AAC | 387 ms, 19 MB | 2719 ms, 63 MB | 7.0 times | 235.4 MB |
| Its DTS sound made AAC | 436 ms, 19 MB | 3373 ms, 63 MB | 7.7 times | 248.5 MB |
| Its TrueHD sound made AAC | 560 ms, 15 MB | 9319 ms, 63 MB | 17 times | 258.3 MB |
| Its FLAC sound made AAC | 593 ms, 21 MB | 2868 ms, 66 MB | 4.8 times | 330.9 MB |
| Its Opus sound made AAC | 921 ms, 12 MB | 3108 ms, 64 MB | 3.4 times | 233.3 MB |
| Its AAC sound for six speakers made stereo | 466 ms, 12 MB | 3541 ms, 66 MB | 7.6 times | 231.6 MB |
| How loud it is | 686 ms, 12 MB | 1817 ms, 66 MB | 2.6 times | 237.7 MB |
| All its lines of subtitles | 1.9 ms, 4 MB | 37 ms, 54 MB | 20 times | 1.6 MB |
| One track of subtitles | 1.8 ms, 4 MB | 35 ms, 54 MB | 19 times | 1.6 MB |
| A minute of picture subtitles | 10 ms, 4 MB | none |  | 2.3 MB |
| All its picture subtitles | 18 ms, 4 MB | none |  | 3.5 MB |

The sound of that film is as loud all along, the most work there is to find its
peak. Ten minutes of three real films took 1.4 to 1.6 s, and ffmpeg 9.2 s.

## How it is checked

- What a player is given is held against the film by ffmpeg, sample by sample:
  the same bytes, shown at the same time.
- The rest of a file is the same bytes wherever it is taken up, and so is a piece
  whose sound is kept, whatever was asked for before it.
