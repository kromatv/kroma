use std::fmt::{self, Display, Formatter};
use std::fs::File;
use std::io;
use std::path::Path;
use std::sync::Arc;

use crate::bytes::rescaled;
use crate::fragment::{Given, init, named};
use crate::showing::Showing;
use crate::source::{Chosen, Opening, Source, Span};
use crate::standing::{stands_alone, starts_anew};
use crate::stills::Stills;
use crate::track::{Codec, Key, Kind, PICTURE, Sample, Track, Weight};
use crate::wanted::{Made, Sound, Wanted};

const LOOK_BACK: usize = 16;

/// Why a film is not repackaged here.
#[derive(Debug)]
pub enum Unread {
    /// The file could not be read.
    Io(io::Error),
    /// The file holds something this knows nothing of.
    Unknown(&'static str),
}

impl From<io::Error> for Unread {
    fn from(error: io::Error) -> Self {
        Self::Io(error)
    }
}

impl Display for Unread {
    fn fmt(&self, f: &mut Formatter<'_>) -> fmt::Result {
        match self {
            Self::Io(error) => write!(f, "the film could not be read: {error}"),
            Self::Unknown(what) => write!(f, "{what} is not repackaged here"),
        }
    }
}

impl std::error::Error for Unread {}

/// A film opened for its picture and some of its tracks of sound.
pub struct Film {
    size: u64,
    source: Source,
    picture: Track,
    sounds: Vec<Sound>,
    /// When the film begins, on the clock the file gives its picture.
    begins: i64,
    /// How long before it is shown a picture is decoded.
    wait: i64,
    /// Whether some pictures come with the sets they are decoded by.
    restates: bool,
}

impl Film {
    /// Opens the film at `path` with the tracks of sound `asked` for, each by its
    /// number among those alone. A film without any sound has none of them.
    pub fn open(path: &Path, asked: &[(usize, Wanted)]) -> Result<Arc<Self>, Unread> {
        let file = File::open(path)?;
        let source = Source::open(&file)?.ok_or(Unread::Unknown("this kind of file"))?;
        let picture = picture(&source)?;
        let mut buf = Vec::new();
        let chosen = Chosen {
            picture: &picture,
            sounds: heard(&source, asked)?,
        };
        let opening = source.opening(&chosen, &mut buf)?;
        let first = First::of(opening, &buf, &chosen);
        let sounds = first.sounds(&chosen, asked)?;
        let held = first.of_track(PICTURE).next();
        Ok(Arc::new(Self {
            restates: held.is_some_and(|(_, held)| stands_alone(&picture, held)),
            wait: wait(&first.samples),
            begins: first.begins,
            size: file.metadata()?.len(),
            source,
            picture,
            sounds,
        }))
    }

    /// The film from the last picture at or before `secs` a player can begin
    /// with, or from its very start.
    pub fn from(self: &Arc<Self>, secs: f64) -> io::Result<Showing> {
        const AT_THE_TOP: f64 = 0.5;
        let keys = self.source.keys();
        let start = (secs * f64::from(self.picture.scale)).round() as i64 + self.begins;
        let after = keys.partition_point(|key| key.time <= start);
        if secs <= AT_THE_TOP || after <= 1 {
            return Ok(Showing::new(self, 0));
        }
        for index in (1..after).rev().take(LOOK_BACK) {
            if self.begins_well(keys[index])? {
                return Ok(Showing::new(self, index));
            }
        }
        Ok(Showing::new(self, after - 1))
    }

    // Where pictures come with the sets they are decoded by, one without them
    // may lean on some sent before it, which a player that begins there never saw.
    pub(crate) fn begins_well(&self, key: Key) -> io::Result<bool> {
        Ok(!self.restates || stands_alone(&self.picture, &self.start_of(key)?))
    }

    /// Whether a decoder can be started at `key` with all that follows it.
    pub(crate) fn starts_anew(&self, key: Key) -> io::Result<bool> {
        Ok(self.picture.codec != Codec::H264 || starts_anew(&self.picture, &self.start_of(key)?))
    }

    fn start_of(&self, key: Key) -> io::Result<Vec<u8>> {
        const SETS: usize = 4 << 10;
        self.picture_at(key, (SETS, &mut Vec::new()))
    }

    /// The picture `key` is, as a player is given it, or about `most` bytes of a
    /// longer one.
    pub(crate) fn picture_at(&self, key: Key, until: (usize, &mut Vec<u8>)) -> io::Result<Vec<u8>> {
        let chosen = Chosen {
            picture: &self.picture,
            sounds: Vec::new(),
        };
        self.source.picture_at(&chosen, key, until)
    }

    /// The pictures shown at `moments`, in seconds, each the last there that stands
    /// alone.
    pub fn stills(self: &Arc<Self>, moments: impl IntoIterator<Item = f64>) -> Stills {
        Stills::new(self, moments)
    }

    /// What a player reads before the film.
    pub(crate) fn init(&self) -> Vec<u8> {
        init(&self.given())
    }

    pub(crate) fn given(&self) -> Given<'_> {
        Given {
            picture: &self.picture,
            sounds: self.sounds.iter().map(Sound::heard).collect(),
            texts: Vec::new(),
            lasting: None,
        }
    }

    pub(crate) fn picture(&self) -> &Track {
        &self.picture
    }

    pub(crate) fn sounds(&self) -> &[Sound] {
        &self.sounds
    }

    /// Those of its sounds that AAC is made of.
    pub(crate) fn made(&self) -> impl Iterator<Item = Made<'_>> {
        self.sounds
            .iter()
            .enumerate()
            .filter_map(|(nth, sound)| sound.made(nth))
    }

    /// How many bytes the file it is read from has.
    pub(crate) fn size(&self) -> u64 {
        self.size
    }

    pub(crate) fn wait(&self) -> i64 {
        self.wait
    }

    pub(crate) fn keys(&self) -> &[Key] {
        self.source.keys()
    }

    /// Where the film ends, on the clock of its picture.
    pub(crate) fn end(&self) -> i64 {
        let last = self.keys().last().map_or(0, |key| self.shown(*key));
        (self.source.lasting() - self.begins).max(last + 1)
    }

    /// When the first picture of `span` is shown, on the clock of the picture.
    pub(crate) fn first_shown(&self, span: Span) -> i64 {
        let first = span.from.or_else(|| self.keys().first().copied());
        first.map_or(0, |key| self.shown(key))
    }

    /// What the samples of `track` come to as a player is given them, where the
    /// file says.
    pub(crate) fn weight(&self, track: &Track) -> Option<Weight> {
        let Weight { samples, bytes } = track.weight?;
        Some(Weight {
            samples,
            bytes: bytes + samples * track.prefix.len() as u64,
        })
    }

    /// When `key` is shown, on the clock of the picture and since the film began.
    pub(crate) fn shown(&self, key: Key) -> i64 {
        (key.time - self.begins).max(0)
    }

    pub(crate) fn read(&self, span: Span, buf: &mut Vec<u8>) -> io::Result<Vec<Sample>> {
        let sounds = self.sounds.iter().map(Sound::track).collect();
        let chosen = Chosen {
            picture: &self.picture,
            sounds,
        };
        let mut samples = self.source.read(&chosen, span, buf)?;
        if self.begins > 0 {
            for sample in &mut samples {
                sample.time -= since(self.begins, sample.of, &chosen);
            }
        }
        Ok(samples)
    }
}

fn of(source: &Source, kind: Kind) -> impl Iterator<Item = &Track> {
    source
        .tracks()
        .iter()
        .filter(move |track| track.kind == kind)
}

fn picture(source: &Source) -> Result<Track, Unread> {
    let picture = of(source, Kind::Picture).next();
    let picture = picture.ok_or(Unread::Unknown("a file without a picture"))?;
    named(picture).ok_or(Unread::Unknown("what the picture is coded as"))?;
    if !is_indexed(source, picture) {
        return Err(Unread::Unknown("a film with no index of all of it"));
    }
    Ok(picture.clone())
}

// Whether a player can be given the film in pieces: nowhere is it far from one
// picture of the index to the next, nor from the last to its end.
fn is_indexed(source: &Source, picture: &Track) -> bool {
    const FAR: i64 = 30;
    let far = FAR * i64::from(picture.scale);
    let keys = source.keys();
    let ends = keys.last().map(|last| source.lasting() - last.time);
    let mut apart = keys
        .windows(2)
        .map(|two| two[1].time - two[0].time)
        .chain(ends);
    !keys.is_empty() && apart.all(|apart| apart <= far)
}

fn heard<'a>(source: &'a Source, asked: &[(usize, Wanted)]) -> Result<Vec<&'a Track>, Unread> {
    if of(source, Kind::Sound).next().is_none() {
        return Ok(Vec::new());
    }
    let heard = asked
        .iter()
        .map(|(number, _)| of(source, Kind::Sound).nth(*number));
    let heard: Option<Vec<&Track>> = heard.collect();
    heard.ok_or(Unread::Unknown("a track of sound the film does not have"))
}

/// The first samples of a film, on a clock that begins with it.
struct First<'a> {
    begins: i64,
    samples: Vec<Sample>,
    held: &'a [u8],
}

impl<'a> First<'a> {
    fn of(
        Opening {
            mut samples,
            begins,
        }: Opening,
        held: &'a [u8],
        chosen: &Chosen<'_>,
    ) -> Self {
        let begins = begins.max(0);
        for sample in &mut samples {
            sample.time -= since(begins, sample.of, chosen);
        }
        Self {
            begins,
            samples,
            held,
        }
    }

    fn of_track(&self, of: usize) -> impl Iterator<Item = (i64, &'a [u8])> {
        let all = self.samples.iter().filter(move |sample| sample.of == of);
        all.filter_map(|sample| Some((sample.time, self.held.get(sample.range())?)))
    }

    fn sounds(&self, chosen: &Chosen<'_>, asked: &[(usize, Wanted)]) -> Result<Vec<Sound>, Unread> {
        let each = chosen.sounds.iter().zip(asked).zip(PICTURE + 1..);
        let sound = |((track, (_, wanted)), of): ((&&Track, &(usize, Wanted)), usize)| {
            let first: Vec<_> = self.of_track(of).collect();
            if first.is_empty() {
                return Err(Unread::Unknown("sound that begins late in the film"));
            }
            Sound::of((*track).clone(), *wanted, &first)
        };
        each.map(sound).collect()
    }
}

// `begins`, which is on the clock of the picture, on the one of the track at `of`.
fn since(begins: i64, of: usize, chosen: &Chosen<'_>) -> i64 {
    let track = chosen.tracks().find(|(at, _)| *at == of);
    track.map_or(begins, |(_, track)| {
        rescaled(begins, (chosen.picture.scale, track.scale))
    })
}

// The most a picture is decoded ahead of its turn, by the first ones. The last
// few read may be shown after some that were not.
fn wait(opening: &[Sample]) -> i64 {
    const UNSURE: usize = 16;
    let pictures = opening.iter().filter(|sample| sample.of == PICTURE);
    let decoded: Vec<i64> = pictures.map(|sample| sample.time).collect();
    let mut shown = decoded.clone();
    shown.sort_unstable();
    let sure = decoded.len().saturating_sub(UNSURE).max(1);
    let ahead = shown.iter().zip(&decoded).take(sure);
    ahead
        .map(|(shown, decoded)| shown - decoded)
        .max()
        .unwrap_or(0)
        .max(0)
}

#[cfg(test)]
mod tests;
