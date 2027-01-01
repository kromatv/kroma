use kv1_sound::{
    Blend, Converter, Form, Listener, Making, Meter, Mono, Stream, aac, dolby, dts, flac, opus,
    silent_aac, truehd,
};

use crate::bytes::believed;
use crate::film::Unread;
use crate::fragment::Heard;
use crate::track::{Codec, Track};

/// What a player is given of a track of sound.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Wanted {
    /// The track as the film holds it.
    Kept,
    /// Another form made out of it. Stereo where the form is not made at the rate of
    /// the track.
    Made(Making),
    /// The same for passages of a film whose sounds go on one under the other. AAC that
    /// is not read here is kept.
    Blended(Making),
}

impl From<Form> for Wanted {
    fn from(form: Form) -> Self {
        Self::Made(form.into())
    }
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

/// A track of sound that is made into another form.
#[derive(Clone, Copy)]
pub(crate) struct Made<'a> {
    /// Its place among those a player is given.
    pub(crate) nth: usize,
    sound: &'a Sound,
    stream: &'a Stream,
    making: Making,
}

impl Sound {
    /// `first` is when each of its first samples is heard, and what it holds.
    pub(crate) fn of(
        mut track: Track,
        wanted: Wanted,
        first: &[(i64, &[u8])],
    ) -> Result<Self, Unread> {
        let stream = read_by(wanted, &track, first);
        if let Some(stream) = &stream {
            track.rate = stream.rate();
        }
        let step =
            step(&track, stream.as_ref()).ok_or(Unread::Unknown("what the sound is coded as"))?;
        let wanted = given(wanted, (track.codec, stream.as_ref())).ok_or(Unread::Unknown(
            "what the sound is coded as, for a player to be given it",
        ))?;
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
        match self.form() {
            Some(_) => &[],
            None => &self.track.prefix,
        }
    }

    /// What it is made into, or `None` where it is kept.
    pub(crate) fn form(&self) -> Option<Form> {
        match self.wanted {
            Wanted::Kept => None,
            Wanted::Made(making) | Wanted::Blended(making) => Some(making.form),
        }
    }

    pub(crate) fn heard(&self) -> Heard<'_> {
        match self.form() {
            Some(form) => Heard::Made {
                track: &self.track,
                form,
            },
            None => Heard::Kept {
                track: &self.track,
                stream: self.stream.as_ref(),
            },
        }
    }

    /// How many samples each sample of the stream lasts.
    pub(crate) fn step(&self) -> u32 {
        self.form().map_or(self.step, Form::step)
    }

    /// How many a block of the file lasts.
    pub(crate) fn lasting(&self) -> u64 {
        u64::from(self.step)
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

    /// What tells how loud it is, where it is not one players are only ever given as
    /// it is.
    pub(crate) fn meter(&self) -> Option<Meter> {
        self.stream.as_ref().map(Meter::new)
    }

    /// What plays it for two speakers, under the same condition as [`Self::meter`].
    pub(crate) fn listener(&self) -> Option<Listener> {
        self.stream.as_ref().map(Listener::new)
    }

    /// What plays it for one speaker at `rate` samples a second, under the same
    /// condition.
    pub(crate) fn mono(&self, rate: u32) -> Option<Mono> {
        let stream = self.stream.as_ref()?;
        Some(Mono::new(stream, rate))
    }

    /// What a player is given of a sound that is kept where nothing is heard, for as
    /// long as a block of it lasts, or `None` where it is not AAC.
    pub(crate) fn silence(&self) -> Option<Vec<u8>> {
        match self.track.codec {
            Codec::Aac => silent_aac(&self.track.config),
            _ => None,
        }
    }

    /// What makes another form of it, as the sound number `nth`, or `None` where it
    /// is kept.
    pub(crate) fn made(&self, nth: usize) -> Option<Made<'_>> {
        match (&self.wanted, &self.stream) {
            (Wanted::Made(making), Some(stream)) => Some(Made {
                nth,
                sound: self,
                stream,
                making: *making,
            }),
            _ => None,
        }
    }
}

impl Made<'_> {
    pub(crate) fn converter(&self, first: u64) -> Converter {
        let step = i64::from(self.sound.step);
        let opening = (self.sound.opening + self.sound.later).rem_euclid(step) as u64;
        Converter::new(self.stream, self.making, (opening, first))
    }

    /// What makes passages of it from `first` on.
    pub(crate) fn blend(&self, first: u64) -> Blend {
        Blend::new(self.stream, self.making, first)
    }

    /// How many samples of each channel make a second.
    pub(crate) fn rate(&self) -> u32 {
        self.stream.rate()
    }

    /// How many samples a converter reads before it makes what it would have made from the
    /// beginning of the film on.
    pub(crate) fn warm(&self) -> u32 {
        self.stream.warm()
    }

    /// How many samples a block of the file lasts.
    pub(crate) fn block(&self) -> u32 {
        self.sound.step
    }
}

// What a player can be given of `wanted`, or `None` for a sound it would not hear.
fn given(wanted: Wanted, (codec, stream): (Codec, Option<&Stream>)) -> Option<Wanted> {
    match wanted {
        Wanted::Kept => {
            let is_heard = !matches!(stream, Some(Stream::Dts(_) | Stream::TrueHd(_)));
            is_heard.then_some(wanted)
        }
        Wanted::Blended(_) if codec == Codec::Aac && stream.is_none() => Some(Wanted::Kept),
        Wanted::Made(making) | Wanted::Blended(making) => {
            let rate = stream?.rate();
            let mut forms = [making.form, Form::Stereo].into_iter();
            let form = forms.find(|form| form.takes(rate))?;
            Some(Wanted::Made(Making { form, ..making }))
        }
    }
}

// What the track is read by, if it is. AAC is where it is not kept alone.
fn read_by(wanted: Wanted, track: &Track, first: &[(i64, &[u8])]) -> Option<Stream> {
    match (wanted, track.codec) {
        (Wanted::Kept, Codec::Aac) => None,
        (_, Codec::Aac) => read_aac(track, first),
        _ => first.iter().find_map(|(_, held)| stream(track, held)),
    }
}

// AAC may hold more in its samples than the track says.
fn read_aac(track: &Track, first: &[(i64, &[u8])]) -> Option<Stream> {
    let stream = aac::Stream::of(&track.config)?;
    let each = first
        .iter()
        .map(|(_, held)| [&track.prefix, *held].concat());
    stream.told_by(each).map(Stream::Aac)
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
    match track.codec {
        Codec::Aac => (!track.config.is_empty()).then(|| aac::lasting(&track.config, track.rate)),
        _ => stream.map(Stream::lasting).filter(|lasting| *lasting > 0),
    }
}
