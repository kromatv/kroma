# KV1 subtitles

What a film says in writing, made into what a player draws. Lines become WebVTT,
and the pictures of a Blu-ray or a DVD become small PNG files. No program is
started, and nothing here reads a file: it is given what a film holds, one
subtitle after the other.

| Read here | Made into |
| --- | --- |
| SubRip, ASS, SSA, WebVTT | WebVTT, with what is bold, in italics or underlined |
| Blu-ray (PGS) | PNG of 256 colors, each with its place on the screen |
| DVD (VobSub) | PNG of 4 colors, each with its place on the screen |

## Lines

A [`Script`] is what the file tells of a track, by the name Matroska has for it. A
[`Vtt`] is given each line with its times, in milliseconds.

```rust
use kv1_subtitles::{Script, Vtt};

let script = Script::of("S_TEXT/UTF8", &[]).ok_or("not lines")?;
let mut vtt = Vtt::default();
vtt.add((500, Some(2000)), script.said(b"<i>Who is there?</i>"));

let vtt = vtt.finish().ok_or("nothing was said")?;

assert!(vtt.starts_with("WEBVTT"));
assert!(vtt.contains("00:00.500 --> 00:02.000\n<i>Who is there?</i>"));
# Ok::<(), &str>(())
```

## Pictures

[`Pictures`] is given what a track holds, in the order of the film, and says what
is on the screen from then on: a few pictures, each with its place, or nothing.

```rust
use kv1_subtitles::Pictures;

fn png(track: &[Vec<u8>]) -> Vec<Vec<u8>> {
    let Some(mut pictures) = Pictures::of("S_HDMV/PGS", &[]) else {
        return Vec::new();
    };
    let drawn = track.iter().filter_map(|held| pictures.read(held));
    drawn.flat_map(|drawn| drawn.pictures).map(|picture| picture.png()).collect()
}

assert!(png(&[vec![0; 3]]).is_empty());
```

Some of what a track holds needs what came before it. `Pictures::stands_alone`
says where a reader can begin, for a player that jumps into the middle of a film.
