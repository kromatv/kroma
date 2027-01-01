# KV1 sound

The sound of a film made into what its player reads, in this process: stereo AAC,
which every browser, phone and television plays, AAC for the six speakers of a
computer, or AC-3 for those of a home cinema. No program is started, and it has no dependency.

| Read here | Up to | Written from |
| --- | --- | --- |
| AAC-LC, HE-AAC and HE-AAC v2, heard at 44.1 or 48 kHz | 7.1, by its first six channels | ISO/IEC 14496-3 |
| AC-3, E-AC-3 | 7.1, by its first six channels | ATSC A/52 |
| DTS | 6.1, and what DTS-HD holds of it | ETSI TS 102 114 |
| FLAC | 7.1 | RFC 9639 |
| Opus | 7.1 | RFC 6716, RFC 8251 |
| TrueHD | 5.1, or the stereo mix its maker put in it | Dolby's bitstream description |

| Made here | Speakers | Pace | From |
| --- | --- | --- | --- |
| [`Form::Stereo`] | left and right | AAC-LC, 192 kb/s | 44.1 and 48 kHz |
| [`Form::Room`] | left, middle, right, bass, two behind | AAC-LC, 448 kb/s | 44.1 and 48 kHz |
| [`Form::Cinema`] | left, middle, right, bass, two behind | AC-3, 640 kb/s | 48 kHz |

A room of 6.1 or 7.1 is folded into six speakers, one of 5.1 is kept as it is, and
what a track has no sound for stays silent.

## How to use it

A [`Stream`] is what the first sample of a track says of all of it. A
[`Converter`] is given the samples in order, and gives back frames of AAC.

```rust
use kv1_sound::{Converter, Form, Stream, dolby};
# let track: &[&[u8]] = &include_bytes!("src/dolby/decoder/six-tones.ac3").chunks(896).collect::<Vec<_>>();

let stream = dolby::Stream::of(track[0]).map(Stream::Dolby).ok_or("not Dolby sound")?;
assert!(Form::Stereo.takes(stream.rate()));

let mut converter = Converter::new(&stream, Form::Stereo, (0, 0));
let mut frames = converter.convert(track.iter().copied());
let end = converter.finish();
frames.bytes.extend(end.bytes);

assert_eq!(Form::Stereo.config(48_000), [0x11, 0x90]);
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
use kv1_sound::{Converter, Form, Stream, dolby};
# let track: &[&[u8]] = &include_bytes!("src/dolby/decoder/six-tones.ac3").chunks(896).collect::<Vec<_>>();
# let stream = dolby::Stream::of(track[0]).map(Stream::Dolby).ok_or("not Dolby sound")?;

let third = 2 * u64::from(stream.lasting());
let mut converter = Converter::new(&stream, Form::Stereo, (0, third));
let frames = converter.convert(track[2..].iter().copied());

assert_eq!(frames.from % u64::from(Form::Stereo.step()), 0);
# Ok::<(), &str>(())
```

## One passage after another

A [`Blend`] makes some passages of a track into one sound with no seam in it. Each
comes in within a quarter of a second, and what is read past its end goes on under
the beginning of the next. One coder makes the frames of all of them.

```rust
use kv1_sound::{Blend, Form, Passage, Stream, dolby};
# let track: &[&[u8]] = &include_bytes!("src/dolby/decoder/six-tones.ac3").chunks(896).collect::<Vec<_>>();
# let stream = dolby::Stream::of(track[0]).map(Stream::Dolby).ok_or("not Dolby sound")?;

let mut blend = Blend::new(&stream, Form::Stereo, 0);
let first = Passage { heard: 0..3000, is_last: false };
let second = Passage { heard: 3000..7000, is_last: true };

let frames = blend.hear(&first, (0, track.iter().copied())).and(blend.end());
let frames = frames.and(blend.hear(&second, (3000, track.iter().copied())));
let frames = frames.and(blend.end());

assert_eq!(frames.sizes.len(), 7000_usize.div_ceil(1024));
# Ok::<(), &str>(())
```

A passage is best cut where nobody speaks: [`Pauses`] tells how calm each moment is
beside the rest, by how loud the sound is where voices are.

## As loud as the last film

A [`Making`] says more than the form. `levels` hold the loud parts down, and
nothing goes past full scale. `speech` is how loud people speak in the track, in
LUFS: the sound is not touched, and a receiver reads it to play every film with
speech at the same level.

```rust
use kv1_sound::{Form, Levels, Making};

let evened = Making {
    levels: Some(Levels {
        before: 1.6,
        threshold: 0.063,
        ratio: 4.0,
        attack: 10.0,
        release: 250.0,
        knee: 6.0,
        gain: 1.4,
    }),
    ..Making::from(Form::Cinema)
};
let told = Making { speech: Some(-24.0), ..Making::from(Form::Cinema) };
# assert_ne!(evened, told);
```

## How loud a track is

A [`Meter`] is given all the samples of a track in order, and tells how loud it is
as EBU R 128 does: with the K weighting and the gates of ITU-R BS.1770, the range
of EBU Tech 3342, and a peak looked for at four times the rate. Its tests are
sounds in the manner of EBU Tech 3341 and 3342.

```rust
use kv1_sound::{Meter, Stream, dolby};
# let track: &[&[u8]] = &include_bytes!("src/dolby/decoder/six-tones.ac3").chunks(896).cycle().take(42).collect::<Vec<_>>();
# let stream = dolby::Stream::of(track[0]).map(Stream::Dolby).ok_or("not Dolby sound")?;

let mut meter = Meter::new(&stream);
meter.hear(track.iter().copied());
let loudness = meter.loudness();

assert!(loudness.all < 0.0 && loudness.middle < loudness.all);
# Ok::<(), &str>(())
```

## What it sounds like

A [`Listener`] gives each block as two speakers play it, for whatever looks for
something in the sound: a left and a right sample after another, in 16 bits.

```rust
use kv1_sound::{Listener, Stream, dolby};
# let track: &[&[u8]] = &include_bytes!("src/dolby/decoder/six-tones.ac3").chunks(896).collect::<Vec<_>>();
# let stream = dolby::Stream::of(track[0]).map(Stream::Dolby).ok_or("not Dolby sound")?;

let mut listener = Listener::new(&stream);
let mut samples = 0;
for block in track {
    samples += listener.hear(block).len() / 2;
}

assert_eq!(samples, track.len() * stream.lasting() as usize);
# Ok::<(), &str>(())
```

A [`Mono`] gives it as one speaker plays it, at the rate that whoever listens wants:
16 kHz for what writes down what is said.

```rust
use kv1_sound::{Mono, Stream, dolby};
# let track: &[&[u8]] = &include_bytes!("src/dolby/decoder/six-tones.ac3").chunks(896).collect::<Vec<_>>();
# let stream = dolby::Stream::of(track[0]).map(Stream::Dolby).ok_or("not Dolby sound")?;

let mut mono = Mono::new(&stream, 16_000);
let mut samples = 0;
for block in track {
    samples += mono.hear(block, 0).len();
}
samples += mono.finish().len();

assert_eq!(samples, track.len() * stream.lasting() as usize / 3);
# Ok::<(), &str>(())
```

## Damaged files

A block that cannot be read is heard as silence that lasts as long as the block
says, so picture and sound stay together. `tests/damaged.rs` flips bits, cuts
blocks short and replaces them with noise, in every kind of sound.

## What it costs

On one core of an Intel Xeon at 2.3 GHz, the kind a cloud rents, with
`cargo bench -p kv1-sound --bench speed`:

| Sound | A minute made stereo AAC | A minute made AAC 5.1 | A minute made AC-3 5.1 |
| --- | ---: | ---: | ---: |
| AAC | 238 ms, 252 times quicker than heard | 450 ms, 133 times quicker than heard | 475 ms, 126 times quicker than heard |
| HE-AAC | 404 ms, 149 times quicker than heard | 669 ms, 90 times quicker than heard | 674 ms, 89 times quicker than heard |
| HE-AAC v2 | 252 ms, 238 times quicker than heard | 375 ms, 160 times quicker than heard | 404 ms, 149 times quicker than heard |
| AC-3 | 188 ms, 318 times quicker than heard | 395 ms, 152 times quicker than heard | 384 ms, 156 times quicker than heard |
| E-AC-3 | 180 ms, 332 times quicker than heard | 381 ms, 157 times quicker than heard | 369 ms, 163 times quicker than heard |
| DTS | 230 ms, 261 times quicker than heard | 474 ms, 127 times quicker than heard | 458 ms, 131 times quicker than heard |
| FLAC | 234 ms, 256 times quicker than heard | 408 ms, 147 times quicker than heard | 351 ms, 171 times quicker than heard |
| Opus | 595 ms, 101 times quicker than heard | 786 ms, 76 times quicker than heard | 756 ms, 79 times quicker than heard |
| TrueHD | 309 ms, 194 times quicker than heard | 429 ms, 140 times quicker than heard | 413 ms, 145 times quicker than heard |

## How it is checked

- Each reader is held against a decoder made by others, sample by sample: Opus by
  the twelve test files of RFC 8251, the rest by what ffmpeg plays.
- AAC was read from the test sounds of its standard too. HE-AAC tells its high notes
  only in its samples, and some tracks say how to make them a second or more after they
  begin. So [`aac::Stream::told_by`] is given the first of them, goes as far as it has
  to and reads all of those again by what it found. It is `None` for a track that uses
  what is not read here.
- HE-AAC v2 tells how its one channel becomes two in 20 bands or in 34. Those 34 are
  heard in 20, as in the simpler of the two decoders of the standard. ffmpeg splits
  them finer, so the two differ there.
- The tables of Opus come from the code that is part of RFC 6716.
  `third-party.json` names it and `LICENSE-opus.txt` is its license.
