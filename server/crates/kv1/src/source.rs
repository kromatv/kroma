use std::fs::File;
use std::io;
use std::path::Path;

use crate::film::Unread;
use crate::index::Index;
use crate::matroska::Matroska;
use crate::mp4::Mp4;
use crate::track::{Key, Kind, Sample, Track};

/// The tracks of a film a player is given.
pub(crate) struct Chosen<'a> {
    pub(crate) picture: &'a Track,
    pub(crate) sounds: Vec<&'a Track>,
}

impl<'a> Chosen<'a> {
    /// Each track with its place among them, which is what its samples are of.
    pub(crate) fn tracks(&self) -> impl Iterator<Item = (usize, &'a Track)> + '_ {
        std::iter::once(self.picture)
            .chain(self.sounds.iter().copied())
            .enumerate()
    }
}

/// The film from one picture to another. It begins or ends with the film itself
/// where it names none.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Span {
    pub(crate) from: Option<Key>,
    pub(crate) until: Option<Key>,
}

/// The first samples of a film, and when the earliest of any of its tracks is
/// shown or heard, on the clock of its picture.
pub(crate) struct Opening {
    pub(crate) samples: Vec<Sample>,
    pub(crate) begins: i64,
}

/// A film as its file holds it.
pub(crate) enum Source {
    Matroska(Matroska),
    Mp4(Mp4),
}

impl Source {
    /// `None` for a file of another kind.
    pub(crate) fn open(file: &File) -> io::Result<Option<Self>> {
        if let Some(film) = Matroska::open(file)? {
            return Ok(Some(Self::Matroska(film)));
        }
        Ok(Mp4::open(file)?.map(Self::Mp4))
    }

    /// The film at `path`, with how many bytes its file has.
    pub(crate) fn at(path: &Path) -> Result<(Self, u64), Unread> {
        let file = File::open(path)?;
        let source = Self::open(&file)?.ok_or(Unread::Unknown("this kind of file"))?;
        Ok((source, file.metadata()?.len()))
    }

    /// The first of its pictures.
    pub(crate) fn picture(&self) -> Result<&Track, Unread> {
        let mut tracks = self.tracks().iter();
        let picture = tracks.find(|track| track.kind == Kind::Picture);
        picture.ok_or(Unread::Unknown("a file without a picture"))
    }

    /// Has the film go by `index`, which an MP4 file always has of its own.
    pub(crate) fn go_by(&mut self, index: &Index) {
        if let Self::Matroska(film) = self {
            film.go_by(index);
        }
    }

    /// The index going through the film tells, or `None` once `goes_on` says no.
    pub(crate) fn survey(
        &self,
        goes_on: &mut dyn FnMut() -> bool,
    ) -> Result<Option<Index>, Unread> {
        match self {
            Self::Matroska(film) => Ok(film.survey(self.picture()?, goes_on)?),
            Self::Mp4(_) => Err(Unread::Unknown("an MP4 file with no index of all of it")),
        }
    }

    pub(crate) fn tracks(&self) -> &[Track] {
        match self {
            Self::Matroska(film) => film.tracks(),
            Self::Mp4(film) => film.tracks(),
        }
    }

    /// The pictures of the film nothing before them is needed for.
    pub(crate) fn keys(&self) -> &[Key] {
        match self {
            Self::Matroska(film) => film.keys(),
            Self::Mp4(film) => film.keys(),
        }
    }

    /// How much sooner than `key` the first picture that comes after it is shown, on
    /// the clock of the picture.
    pub(crate) fn leading(&self, key: Key, picture: &Track) -> io::Result<i64> {
        match self {
            Self::Matroska(film) => film.leading(key, picture),
            Self::Mp4(film) => Ok(film.leading(key, picture)),
        }
    }

    /// When the first sample of each track of sound that comes with `key` or soon after
    /// is heard, on the clock of the track.
    pub(crate) fn heard_from(&self, key: Key, chosen: &Chosen<'_>) -> io::Result<Vec<Option<i64>>> {
        match self {
            Self::Matroska(film) => film.heard_from(key, chosen),
            Self::Mp4(film) => Ok(film.heard_from(key, chosen)),
        }
    }

    /// Where the film ends, on the clock of its picture.
    pub(crate) fn lasting(&self) -> i64 {
        match self {
            Self::Matroska(film) => film.lasting(),
            Self::Mp4(film) => film.lasting(),
        }
    }

    /// The opening of the film, enough of it to hold `least` samples of each track of
    /// sound unless one begins late.
    pub(crate) fn opening(
        &self,
        chosen: &Chosen<'_>,
        (least, buf): (usize, &mut Vec<u8>),
    ) -> io::Result<Opening> {
        match self {
            Self::Matroska(film) => film.opening(chosen, (least, buf)),
            Self::Mp4(film) => film.opening(chosen, (least, buf)),
        }
    }

    /// The picture `key` is, or about `most` bytes of a longer one.
    pub(crate) fn picture_at(
        &self,
        chosen: &Chosen<'_>,
        key: Key,
        until: (usize, &mut Vec<u8>),
    ) -> io::Result<Vec<u8>> {
        match self {
            Self::Matroska(film) => film.picture_at(chosen, key, until),
            Self::Mp4(film) => film.picture_at(key, until),
        }
    }

    /// Reads a span, puts it after what `buf` holds and says where its samples are in
    /// it, those of a track in the order they are decoded.
    pub(crate) fn read(
        &self,
        chosen: &Chosen<'_>,
        span: Span,
        buf: &mut Vec<u8>,
    ) -> io::Result<Vec<Sample>> {
        match self {
            Self::Matroska(film) => film.read(chosen, span, buf),
            Self::Mp4(film) => film.read(chosen, span, buf),
        }
    }
}
