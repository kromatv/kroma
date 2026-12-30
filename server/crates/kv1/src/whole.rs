//! A film as the file a device keeps of it. The file is never written here: how
//! long it is is known before any of it is read, and any part of it is made
//! again, byte for byte, whenever a device comes back for the rest.

mod end;
mod length;
mod marks;
mod parts;
mod redrawn;
mod seam;
mod smaller;
mod text;

use std::io;
use std::sync::{Arc, Mutex, MutexGuard, OnceLock, PoisonError};

use kv1_shrink::Shrinker;

use crate::film::Film;
use crate::fragment::{Given, init};
use crate::source::Span;
use crate::track::Track as Picture;

use end::{Entry, end, filler};
use marks::Marks;
pub use parts::{Part, Parts, Ready};
pub use redrawn::Redrawn;
pub use seam::Seam;
pub use smaller::Aside;
use text::Track;
pub use text::{Line, Style, Text};

/// Which way a [`Whole`] is laid out. It goes up with every change that moves one
/// of its bytes, for no device to go on with a file begun in another way.
pub const LAYOUT: u32 = 1;

// How the pictures of a file are coded, and made smaller.
struct Ways {
    picture: Picture,
    shrinker: Option<Shrinker>,
    anew: Option<Picture>,
}

impl Ways {
    fn of(picture: Picture) -> Self {
        Self {
            picture,
            shrinker: None,
            anew: None,
        }
    }
}

/// A film with some of its sounds and lines of text, as one file.
pub struct Whole {
    film: Arc<Film>,
    texts: Vec<Track>,
    spans: Vec<Span>,
    init: Vec<u8>,
    len: OnceLock<u64>,
    marks: Mutex<Marks>,
    shrinker: Option<Shrinker>,
    // What the pictures of a part that is drawn anew are coded as.
    anew: Option<Picture>,
}

impl Whole {
    /// `learned` is what another one of the same film [learned](Self::learned), or
    /// nothing.
    pub fn new(film: Arc<Film>, texts: Vec<Text>, learned: &[u8]) -> Arc<Self> {
        let picture = film.picture().clone();
        let whole = Self::of(film, texts, Ways::of(picture));
        whole.marks().read(learned);
        let told = whole.expected().filter(|told| whole.fits_in(*told));
        if let Some(len) = told.or_else(|| whole.made()) {
            let _ = whole.len.set(len);
        }
        Arc::new(whole)
    }

    fn of(film: Arc<Film>, texts: Vec<Text>, ways: Ways) -> Self {
        let spans = film.spans(0, film.seconds_of_a_part());
        let lasting = film.milliseconds(film.end());
        let texts: Vec<Track> = texts
            .into_iter()
            .map(|text| Track::of(text, lasting))
            .collect();
        let given = Given {
            texts: texts.iter().map(|text| text.language).collect(),
            lasting: Some(lasting),
            picture: &ways.picture,
            anew: ways.anew.as_ref(),
            ..film.given()
        };
        let init = init(&given);
        Self {
            marks: Mutex::new(Marks::new(spans.len(), film.sounds().len())),
            len: OnceLock::new(),
            film,
            texts,
            spans,
            init,
            shrinker: ways.shrinker,
            anew: ways.anew,
        }
    }

    /// How many bytes the file has. `None` for a film whose own file does not tell
    /// what its tracks come to, until it was [counted](Self::count), and for one that
    /// is made [smaller](Self::smaller).
    pub fn bytes(&self) -> Option<u64> {
        self.len.get().copied()
    }

    /// Whether what was made of the file so far still fits in the length it was told
    /// to have, which a film that says less than it holds breaks.
    pub fn fits(&self) -> bool {
        self.bytes().is_some_and(|told| self.fits_in(told))
    }

    /// Whether some of its sound is made out of the film's, and not copied.
    pub fn makes_sound(&self) -> bool {
        self.film
            .sounds()
            .iter()
            .any(|sound| sound.form().is_some())
    }

    /// How much of the film was gone through so far, from 0 to 1.
    pub fn known(&self) -> f64 {
        self.marks().known() as f64 / self.spans.len().max(1) as f64
    }

    /// Goes through the rest of the film to tell how long the file is, for as long
    /// as `goes_on` answers that it may.
    pub fn count(self: &Arc<Self>, goes_on: impl Fn() -> bool) -> io::Result<Option<u64>> {
        let known = self.marks().known();
        let mut parts = Parts::after(self, known)?;
        while let Some(part) = parts.read()? {
            part.made();
            if !goes_on() {
                return Ok(None);
            }
        }
        Ok(self.made().map(|made| *self.len.get_or_init(|| made)))
    }

    /// The parts of the file from the one its byte `at` is in, and how many bytes
    /// of that one come before it.
    pub fn from(self: &Arc<Self>, at: u64) -> io::Result<(Parts, u64)> {
        let Some(at) = at.checked_sub(self.init.len() as u64) else {
            return Ok((Parts::all(self), at));
        };
        self.reach(at)?;
        let (index, before) = self.marks().at(at);
        Ok((Parts::after(self, index)?, at - before))
    }

    /// What the file ends with, once all its parts were made.
    pub fn end(&self) -> io::Result<Vec<u8>> {
        let left = self
            .made()
            .and_then(|made| filler(self.bytes().unwrap_or(made).checked_sub(made)?));
        match left {
            Some(filler) => Ok([filler, self.index()].concat()),
            None => Err(io::Error::other("the film is not as long as it says")),
        }
    }

    fn fits_in(&self, told: u64) -> bool {
        let made = self.made();
        let begun = self.init.len() as u64 + self.marks().len();
        let left = told.checked_sub(made.unwrap_or(begun));
        left.is_some_and(|left| made.is_none() || filler(left).is_some())
    }

    /// What was learned of the file so far, which spares another one of the same
    /// film the reading of it.
    pub fn learned(&self) -> Vec<u8> {
        self.marks().written()
    }

    // How long the file is without anything to fill it up, once all of it was made.
    fn made(&self) -> Option<u64> {
        let (known, len) = {
            let marks = self.marks();
            (marks.known(), marks.len())
        };
        (known == self.spans.len()).then(|| (self.init.len() + self.index().len()) as u64 + len)
    }

    // Makes the parts nothing is known of yet up to the byte `at` past the start.
    fn reach(self: &Arc<Self>, at: u64) -> io::Result<()> {
        let (known, len) = {
            let marks = self.marks();
            (marks.known(), marks.len())
        };
        if at < len || known == self.spans.len() {
            return Ok(());
        }
        let mut parts = Parts::after(self, known)?;
        while self.marks().len() <= at {
            let Some(part) = parts.read()? else { break };
            part.made();
        }
        Ok(())
    }

    fn index(&self) -> Vec<u8> {
        let marks = self.marks();
        let tracks = 1 + self.film.sounds().len() + self.texts.len();
        let mut entries: Vec<Vec<Entry>> = vec![Vec::with_capacity(self.spans.len()); tracks];
        let mut place = self.init.len() as u64;
        for (index, mark) in marks.each().enumerate() {
            let pictures = Some(self.film.first_shown(self.spans[index]) as u64);
            let texts = self.texts.iter().map(|text| text.from(self.edges(index)));
            let times = std::iter::once(pictures)
                .chain(mark.heard.iter().copied())
                .chain(texts);
            place += u64::from(mark.before);
            let mut run = 0;
            for (entries, time) in entries.iter_mut().zip(times) {
                if let Some(time) = time {
                    run += 1;
                    entries.push(Entry { time, place, run });
                }
            }
            place += u64::from(mark.len);
        }
        end(&entries)
    }

    // When the part at `index` begins and ends, in milliseconds.
    fn edges(&self, index: usize) -> (u64, u64) {
        let span = self.spans[index];
        let at = |time| self.film.milliseconds(time);
        let from = if index == 0 {
            0
        } else {
            self.film.first_shown(span)
        };
        let until = span
            .until
            .map_or(self.film.end(), |until| self.film.shown(until));
        (at(from), at(until))
    }

    fn marks(&self) -> MutexGuard<'_, Marks> {
        self.marks.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
