use std::fs::File;
use std::io;
use std::ops::{ControlFlow, Range};
use std::path::Path;

use crate::film::Unread;
use crate::matroska::Written;

/// One subtitle as the file holds it, with its times in milliseconds since the
/// film began.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Caption {
    /// The number of its track among those of subtitles.
    pub track: usize,
    /// When it comes up.
    pub from: i64,
    /// When it goes. `None` where the file does not say.
    pub until: Option<i64>,
    /// What the track holds of it.
    pub bytes: Vec<u8>,
}

/// The subtitles of a film, read each from its own place in the file.
pub struct Captions(Written);

impl Captions {
    /// Opens the film at `path`.
    pub fn open(path: &Path) -> Result<Self, Unread> {
        let written = Written::open(&File::open(path)?)?;
        Ok(Self(written.ok_or(Unread::Unknown(
            "subtitles in this kind of file",
        ))?))
    }

    /// What each track of subtitles is coded as, by the name Matroska has for it.
    pub fn codecs(&self) -> impl Iterator<Item = &str> {
        self.0.codecs()
    }

    /// What a decoder of the track is told first.
    pub fn config(&self, track: usize) -> &[u8] {
        self.0.config(track)
    }

    /// Width over height of a frame of `size` pixels laid over the film: the shape
    /// the film is shown in where it is of that size, that of the pixels otherwise.
    pub fn ratio(&self, size: (u16, u16)) -> f64 {
        self.0.ratio(size)
    }

    /// Whether the file tells where each subtitle of the track is. Without that the
    /// film around them is gone through.
    pub fn is_listed(&self, track: usize) -> bool {
        self.0.is_listed(track)
    }

    /// When each subtitle of the track is shown, where the file lists them.
    pub fn times(&self, track: usize) -> Vec<i64> {
        self.0.times(track)
    }

    /// Gives `each` the subtitles of `tracks` that come up within `span`, in the
    /// order of the file, until it breaks.
    pub fn read(
        &self,
        tracks: &[usize],
        span: Range<i64>,
        mut each: impl FnMut(Caption) -> ControlFlow<()>,
    ) -> io::Result<()> {
        self.0.read(tracks, &span, &mut each)
    }
}
