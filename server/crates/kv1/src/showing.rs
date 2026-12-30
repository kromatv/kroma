use std::collections::BTreeSet;
use std::fmt::Write;
use std::io;
use std::sync::{Arc, Mutex, MutexGuard, OnceLock, PoisonError};

use kv1_sound::Converter;

use crate::film::Film;
use crate::opening::Opening;
use crate::piece::{Piece, Share};
use crate::source::Span;
use crate::wanted::Made;

const PIECE_SECONDS: i64 = 2;

/// A film as one viewer or several watch it, from one of its pictures on.
pub struct Showing {
    film: Arc<Film>,
    spans: Vec<Span>,
    converters: Vec<Mutex<Converters>>,
    anywhere: OnceLock<bool>,
}

/// Where a track of sound is for each viewer, for the next piece to go on from it.
#[derive(Default)]
struct Converters {
    ready: Option<(usize, Converter)>,
    given: BTreeSet<usize>,
}

impl Showing {
    pub(crate) fn new(film: &Arc<Film>, first: usize) -> Self {
        Self::of(film, film.spans(first, PIECE_SECONDS))
    }

    /// The film from its picture number `first` on, for `seconds` or a little more.
    pub(crate) fn passage(film: &Arc<Film>, first: usize, seconds: f64) -> Self {
        let mut spans = film.spans(first, PIECE_SECONDS);
        let ticks = (seconds * f64::from(film.picture().scale)) as i64;
        let begins = spans.first().map_or(0, |span| film.first_shown(*span));
        let within = |span: &Span| film.first_shown(*span) - begins < ticks;
        spans.truncate(spans.partition_point(within));
        Self::of(film, spans)
    }

    fn of(film: &Arc<Film>, spans: Vec<Span>) -> Self {
        Self {
            spans,
            converters: film.sounds().iter().map(|_| Mutex::default()).collect(),
            film: film.clone(),
            anywhere: OnceLock::new(),
        }
    }

    fn starts(&self, span: &Span) -> f64 {
        let time = span.from.map_or(0, |key| self.film.shown(key));
        time as f64 / f64::from(self.film.picture().scale)
    }

    /// The second of the film it begins with.
    pub fn start(&self) -> f64 {
        self.spans.first().map_or(0.0, |span| self.starts(span))
    }

    /// How many pieces it is cut in.
    pub fn len(&self) -> usize {
        self.spans.len()
    }

    /// Whether it has none, as a film with no picture would.
    pub fn is_empty(&self) -> bool {
        self.spans.is_empty()
    }

    /// How many seconds each piece lasts.
    pub fn lasting(&self) -> impl Iterator<Item = f64> + '_ {
        let end = self.film.end() as f64 / f64::from(self.film.picture().scale);
        let ends = self
            .spans
            .iter()
            .skip(1)
            .map(|span| self.starts(span))
            .chain([end]);
        self.spans
            .iter()
            .zip(ends)
            .map(|(span, end)| end - self.starts(span))
    }

    /// The media playlist of pieces that last as long as `lasting` says, `name`
    /// giving each its own.
    pub fn playlist(
        init: &str,
        lasting: impl Iterator<Item = f64>,
        name: impl Fn(usize) -> String,
    ) -> String {
        let lasting: Vec<f64> = lasting.collect();
        let longest = lasting.iter().copied().fold(1.0, f64::max).ceil();
        let mut playlist = format!(
            "#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:{longest}\n\
             #EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:EVENT\n\
             #EXT-X-INDEPENDENT-SEGMENTS\n#EXT-X-MAP:URI=\"{init}\"\n"
        );
        for (index, seconds) in lasting.iter().enumerate() {
            let _ = writeln!(playlist, "#EXTINF:{seconds:.6},\n{}", name(index));
        }
        playlist
    }

    /// What a player reads before the film.
    pub fn init(&self) -> Vec<u8> {
        self.film.init()
    }

    /// The piece at `index`, read and made now, or `None` past the last.
    pub fn piece(&self, index: usize) -> io::Result<Option<Vec<u8>>> {
        let piece = self.read(index)?;
        Ok(piece.map(|piece| piece.finished(&self.film, index as u32 + 1)))
    }

    /// The piece at `index` without its sound.
    pub fn pictures(&self, index: usize) -> io::Result<Option<Vec<u8>>> {
        let Some(span) = self.spans.get(index) else {
            return Ok(None);
        };
        let piece = self.film.piece(*span)?;
        let pictures = Share {
            sounds: Vec::new(),
            ..piece.all()
        };
        Ok(Some(
            piece.written(&self.film, (index as u32 + 1, &pictures)),
        ))
    }

    /// Whether the piece at `index` may need something only a picture before it
    /// says to be decoded.
    pub fn leans_back(&self, index: usize) -> io::Result<bool> {
        match self.spans.get(index).and_then(|span| span.from) {
            Some(key) => Ok(!self.film.begins_well(key)?),
            None => Ok(false),
        }
    }

    /// Whether a player may begin again at any piece, as told by the few that come
    /// after the first.
    pub fn starts_anywhere(&self) -> io::Result<bool> {
        if let Some(anywhere) = self.anywhere.get() {
            return Ok(*anywhere);
        }
        let anywhere = self.next_ones_start_anew()?;
        Ok(*self.anywhere.get_or_init(|| anywhere))
    }

    fn next_ones_start_anew(&self) -> io::Result<bool> {
        const LOOKED_AT: usize = 3;
        for key in self
            .spans
            .iter()
            .skip(1)
            .take(LOOKED_AT)
            .filter_map(|span| span.from)
        {
            if !self.film.starts_anew(key)? {
                return Ok(false);
            }
        }
        Ok(true)
    }

    /// The first `count` pieces of `seconds` each or a little more, which end
    /// at any picture. One that ends where a longer piece does may last less, and
    /// there are fewer of them where the film is shorter.
    pub fn opening(&self, seconds: f64, count: usize) -> io::Result<Opening> {
        let mut opening = Opening::new(&self.film, seconds);
        let mut index = 0;
        while opening.len() < count {
            let Some(piece) = self.read(index)? else {
                break;
            };
            opening.go_on(piece, count);
            index += 1;
        }
        Ok(opening)
    }

    /// When each piece begins, on the clock of the picture, and when the last ends. The
    /// pictures that come after the key it ends with and are shown before are not in it.
    pub(crate) fn edges(&self) -> io::Result<Vec<i64>> {
        let begins = self.spans.iter().map(|span| self.film.first_shown(*span));
        let mut edges: Vec<i64> = begins.collect();
        edges.push(match self.spans.last().and_then(|last| last.until) {
            Some(until) => self.film.shown(until) - self.film.leading(until)?,
            None => self.film.end(),
        });
        Ok(edges)
    }

    pub(crate) fn read(&self, index: usize) -> io::Result<Option<Piece>> {
        let Some(span) = self.spans.get(index) else {
            return Ok(None);
        };
        let mut piece = self.film.piece(*span)?;
        for sound in self.film.made() {
            self.convert(&mut piece, (index, sound))?;
        }
        Ok(Some(piece))
    }

    fn convert(&self, piece: &mut Piece, (index, sound): (usize, Made<'_>)) -> io::Result<()> {
        let nth = sound.nth;
        let from = piece.sounds.get(nth).map_or(0, |heard| heard.from);
        let ready = self.converters(nth).ready.take();
        let ready = ready.filter(|(next, converter)| {
            *next == index && converter.due().abs_diff(from) <= u64::from(sound.block())
        });
        let mut converter = match ready {
            Some((_, converter)) => converter,
            None => self
                .warmed(index, sound)?
                .unwrap_or_else(|| sound.converter(from)),
        };
        piece.convert((nth, index + 1 == self.spans.len()), &mut converter);
        let mut converters = self.converters(nth);
        converters.ready = Some((index + 1, converter));
        converters.given.insert(index);
        Ok(())
    }

    // A player that was given the piece before hears no seam where this one is
    // made by another converter, which is let hear the end of that piece first.
    fn warmed(&self, index: usize, sound: Made<'_>) -> io::Result<Option<Converter>> {
        let is_given = |before: &usize| self.converters(sound.nth).given.contains(before);
        let before = index.checked_sub(1).filter(is_given);
        let Some(span) = before.and_then(|before| self.spans.get(before)) else {
            return Ok(None);
        };
        let tail = self.film.piece(*span)?.tail(sound);
        Ok(tail.map(|tail| tail.converter(sound)))
    }

    fn converters(&self, nth: usize) -> MutexGuard<'_, Converters> {
        self.converters[nth]
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}
