# KV1 sound

The sound of a film as stereo AAC, made in this process. It reads what films
hold and codes the one sound every browser, phone and television plays, with no
program started and no dependency.

| Read here | Up to | Written from |
| --- | --- | --- |
| AC-3, E-AC-3 | 7.1, by its first six channels | ATSC A/52 |
| DTS | 6.1, and what DTS-HD holds of it | ETSI TS 102 114 |
| FLAC | 7.1 | RFC 9639 |
| Opus | 7.1 | RFC 6716, RFC 8251 |
| TrueHD | the stereo mix its maker put in it | Dolby's bitstream description |

What comes out is AAC-LC, stereo, 192 kb/s, at 44.1 or 48 kHz.

## How to use it

A [`Stream`] is what the first sample of a track says of all of it. A
[`Converter`] is given the samples in order, and gives back frames of AAC.

```rust
use kv1_sound::{Converter, Stream, dolby};
# let track: &[&[u8]] = &include_bytes!("src/dolby/decoder/six-tones.ac3").chunks(896).collect::<Vec<_>>();

let stream = dolby::Stream::of(track[0]).map(Stream::Dolby).ok_or("not Dolby sound")?;
assert!(Converter::takes(stream.rate()));

let mut converter = Converter::new(&stream, (0, 0));
let mut frames = converter.convert(track.iter().copied());
let end = converter.finish();
frames.bytes.extend(end.bytes);

assert_eq!(Converter::config(48_000), [0x11, 0x90]);
assert!(!frames.bytes.is_empty());
# Ok::<(), &str>(())
```

## Any piece on its own

A film is asked for a few seconds at a time, and from any place. Every converter
of a track cuts its frames at the same places, whichever block it begins with, so
two pieces made apart follow one another as if they had been made together. A
piece begins a few blocks early, because a reader and the coder both need what was
heard just before.

```rust
use kv1_sound::{Converter, STEP, Stream, dolby};
# let track: &[&[u8]] = &include_bytes!("src/dolby/decoder/six-tones.ac3").chunks(896).collect::<Vec<_>>();
# let stream = dolby::Stream::of(track[0]).map(Stream::Dolby).ok_or("not Dolby sound")?;

let third = 2 * u64::from(stream.lasting());
let mut converter = Converter::new(&stream, (0, third));
let frames = converter.convert(track[2..].iter().copied());

assert_eq!(frames.from % u64::from(STEP), 0);
# Ok::<(), &str>(())
```

## Damaged files

A block that cannot be read is heard as silence that lasts as long as the block
says, so picture and sound stay together. `tests/damaged.rs` flips bits, cuts
blocks short and replaces them with noise, in every kind of sound.

## What it costs

On one core of an Intel Xeon at 2.3 GHz, the kind a cloud rents, with
`cargo bench -p kv1-sound --bench speed`:

| Sound | A minute of it takes | Times quicker than heard |
| --- | ---: | ---: |
| AC-3 | 129 ms | 465 |
| E-AC-3 | 126 ms | 477 |
| DTS | 171 ms | 350 |
| FLAC | 168 ms | 358 |
| Opus | 477 ms | 126 |
| TrueHD | 205 ms | 293 |

## How it is checked

- Each reader is held against a decoder made by others, sample by sample: Opus by
  the twelve test files of RFC 8251, the rest by what ffmpeg plays.
- The tables of Opus come from the code that is part of RFC 6716.
  `third-party.json` names it and `LICENSE-opus.txt` is its license.
