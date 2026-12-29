use kv1_sound::{Converter, Levels, STEP, Stream, dolby, dts, flac, opus, truehd};

use crate::bytes::believed;
use crate::film::Unread;
use crate::fragment::Heard;
use crate::track::{Codec, Track};

/// What a player is given of a track of sound.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Wanted {
    /// The track as the film holds it.
    Kept,
    /// Stereo AAC made out of it, held down where levels are given.
    Aac(Option<Levels>),
}

/// The track of sound of a film that was opened.
pub(crate) struct Sound {
    track: Track,
    wanted: Wanted,
    stream: Option<Stream>,
    /// The sample its first block begins on, as the file has it.
    opening: i64,
    /// How much later every block is heard than the file has it, for the first
    /// that is heard not to begin before the film.
    later: i64,
    /// How many of them one sample of the file lasts.
    step: u32,
}

/// A track of sound that AAC is made of.
#[derive(Clone, Copy)]
pub(crate) struct Made<'a> {
    /// Its place among those a player is given.
    pub(crate) nth: usize,
    sound: &'a Sound,
    stream: &'a Stream,
    levels: Option<&'a Levels>,
}

impl Sound {
    /// `first` is when each of its first samples is heard, and what it holds.
    pub(crate) fn of(
        mut track: Track,
        wanted: Wanted,
        first: &[(i64, &[u8])],
    ) -> Result<Self, Unread> {
        let stream = first.iter().find_map(|(_, held)| stream(&track, held));
        if let Some(stream) = &stream {
            track.rate = stream.rate();
        }
        let step =
            step(&track, stream.as_ref()).ok_or(Unread::Unknown("what the sound is coded as"))?;
        if !can_be_given(wanted, stream.as_ref()) {
            return Err(Unread::Unknown(
                "what the sound is coded as, for a player to be given it",
            ));
        }
        let opening = begins(first.iter().map(|(time, _)| *time), &track, step);
        let later = later(opening, i64::from(step));
        Ok(Self {
            opening,
            later,
            step,
            stream,
            wanted,
            track,
        })
    }

    pub(crate) fn track(&self) -> &Track {
        &self.track
    }

    /// What comes before each sample a player is given of it.
    pub(crate) fn prefix(&self) -> &[u8] {
        if self.is_made() {
            &[]
        } else {
            &self.track.prefix
        }
    }

    pub(crate) fn is_made(&self) -> bool {
        self.wanted != Wanted::Kept
    }

    pub(crate) fn heard(&self) -> Heard<'_> {
        if self.is_made() {
            Heard::Made {
                track: &self.track,
                config: Converter::config(self.track.rate),
            }
        } else {
            Heard::Kept {
                track: &self.track,
                stream: self.stream.as_ref(),
            }
        }
    }

    /// How many samples each sample of the stream lasts.
    pub(crate) fn step(&self) -> u32 {
        if self.is_made() { STEP } else { self.step }
    }

    /// The sample a block at `time` begins on, or `None` for one heard before
    /// the film begins. A file that rounds its times is put right by the place of
    /// the block among the others.
    pub(crate) fn place(&self, time: i64) -> Option<u64> {
        self.from(std::iter::once(time))
    }

    /// The same for the first of several blocks that follow each other, at `times`.
    pub(crate) fn from(&self, times: impl Iterator<Item = i64>) -> Option<u64> {
        let step = i64::from(self.step);
        let past = begins(times, &self.track, self.step) - self.opening;
        let blocks = (past + step / 2).div_euclid(step).max(0);
        u64::try_from(self.opening + self.later + blocks * step).ok()
    }

    /// What makes AAC of it, as the sound number `nth`, or `None` where it is kept.
    pub(crate) fn made(&self, nth: usize) -> Option<Made<'_>> {
        match (&self.wanted, &self.stream) {
            (Wanted::Aac(levels), Some(stream)) => Some(Made {
                nth,
                sound: self,
                stream,
                levels: levels.as_ref(),
            }),
            _ => None,
        }
    }
}

impl Made<'_> {
    pub(crate) fn converter(&self, first: u64) -> Converter {
        let step = i64::from(self.sound.step);
        let opening = (self.sound.opening + self.sound.later).rem_euclid(step) as u64;
        let converter = Converter::new(self.stream, (opening, first));
        match self.levels {
            Some(levels) => converter.levelled(self.stream.rate(), levels),
            None => converter,
        }
    }

    /// How many samples a block of the file lasts.
    pub(crate) fn block(&self) -> u32 {
        self.sound.step
    }
}

fn can_be_given(wanted: Wanted, stream: Option<&Stream>) -> bool {
    match wanted {
        Wanted::Kept => !matches!(stream, Some(Stream::Dts(_) | Stream::TrueHd(_))),
        Wanted::Aac(_) => stream.is_some_and(|stream| Converter::takes(stream.rate())),
    }
}

// What a sample of the track says of all of it, if it does.
fn stream(track: &Track, held: &[u8]) -> Option<Stream> {
    let bytes = [&track.prefix, held].concat();
    match track.codec {
        Codec::Ac3 | Codec::Eac3 => dolby::Stream::of(&bytes).map(Stream::Dolby),
        Codec::Dts => dts::Stream::of(&bytes).map(Stream::Dts),
        Codec::Flac => flac::Stream::of(&track.config).map(Stream::Flac),
        Codec::Opus => opus::Stream::of(&track.config, &bytes).map(Stream::Opus),
        Codec::TrueHd => truehd::Stream::of(&bytes).map(Stream::TrueHd),
        _ => None,
    }
}

fn samples(time: i64, track: &Track) -> i64 {
    let scale = i128::from(track.scale.max(1));
    let samples = i128::from(time) * i128::from(track.rate) + scale / 2;
    believed(samples.div_euclid(scale))
}

// The sample several blocks begin on. A file may round the time of each by more than
// half of a short one, but not that of all of them.
fn begins(times: impl Iterator<Item = i64>, track: &Track, step: u32) -> i64 {
    const TICKS: u64 = 5;
    const MOST: u64 = 1 << 10;
    let tick = TICKS * u64::from(track.rate);
    let several = tick
        .div_ceil(u64::from(track.scale) * u64::from(step))
        .min(MOST);
    let begun = |(nth, time)| samples(time, track) - nth * i64::from(step);
    let begun: Vec<i64> = (0..).zip(times).take(several as usize).map(begun).collect();
    begun
        .iter()
        .sum::<i64>()
        .div_euclid(begun.len().max(1) as i64)
}

// Blocks that begin before the film by more than half of one are left out whole,
// and what is left of that moves all the others.
fn later(opening: i64, step: i64) -> i64 {
    let left_out = (step / 2 - opening).max(0) / step;
    (-(opening + left_out * step)).max(0)
}

fn step(track: &Track, stream: Option<&Stream>) -> Option<u32> {
    const AAC: u32 = 1024;
    match track.codec {
        Codec::Aac => (!track.config.is_empty()).then_some(AAC),
        _ => stream.map(Stream::lasting).filter(|lasting| *lasting > 0),
    }
}
