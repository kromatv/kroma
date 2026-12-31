mod edges;

use std::io;
use std::panic::resume_unwind;
use std::sync::{Arc, Mutex};
use std::thread::{self, ScopedJoinHandle};

use kv1_sound::{Blend, Frames, Passage as Run};

use crate::film::Film;
use crate::held::held;
use crate::piece::{Heard, Piece};
use crate::source::Span;
use crate::wanted::{Made, Sound};

const PIECE_SECONDS: i64 = 2;

/// Passages of a film, given to a player as one short film: what is between them is
/// not there, and nothing tells a decoder that it was. The sound of each goes on for a
/// moment under the next.
pub struct Passages {
    film: Arc<Film>,
    each: Vec<Passage>,
    /// Where each sound that is made is, for the piece of that number to go on from it.
    blends: Vec<Mutex<Option<(usize, Blend)>>>,
}

/// The pieces of a passage, with when each begins in the film and when the last ends.
type Cut = (Vec<Span>, Vec<i64>);

struct Passage {
    spans: Vec<Span>,
    /// When each of its pieces begins in the film, and when the last ends.
    edges: Vec<i64>,
    /// How much sooner than in the film it is shown.
    sooner: i64,
    /// How many ticks of the picture's clock make a second.
    scale: u32,
    is_last: bool,
}

impl Film {
    /// A passage of about `seconds` near each of `moments`, which are in seconds and in
    /// their order. Each begins with a picture a player can begin with, by its moment.
    /// Where it begins and ends is rather in a pause than in the middle of a word. One
    /// whose moment has no such picture near before it is left out, and so is one that
    /// would show again what the one before it did.
    pub fn passages(
        self: &Arc<Self>,
        moments: impl IntoIterator<Item = f64>,
        seconds: f64,
    ) -> io::Result<Passages> {
        let mut each: Vec<Passage> = Vec::new();
        for (spans, edges) in self.cut_round(moments, seconds)?.into_iter().flatten() {
            let (shown, seen) = each.last().map_or((0, 0), Passage::ends);
            if edges[0] >= seen {
                let sooner = edges[0] - shown;
                each.push(Passage {
                    spans,
                    edges,
                    sooner,
                    scale: self.picture().scale,
                    is_last: false,
                });
            }
        }
        if let Some(last) = each.last_mut() {
            last.is_last = true;
        }
        Ok(Passages {
            blends: self.sounds().iter().map(|_| Mutex::default()).collect(),
            film: self.clone(),
            each,
        })
    }

    // All are looked for at once: most of the time that takes is waited for the disk.
    fn cut_round(
        &self,
        moments: impl IntoIterator<Item = f64>,
        seconds: f64,
    ) -> io::Result<Vec<Option<Cut>>> {
        thread::scope(|scope| {
            let begun = moments
                .into_iter()
                .map(|moment| scope.spawn(move || self.passage_by((moment, seconds))));
            let begun: Vec<_> = begun.collect();
            let found = begun.into_iter().map(ScopedJoinHandle::join);
            found
                .map(|found| found.unwrap_or_else(|panic| resume_unwind(panic)))
                .collect()
        })
    }
}

impl Passages {
    /// How many pieces they are cut in.
    pub fn len(&self) -> usize {
        self.each.iter().map(|passage| passage.spans.len()).sum()
    }

    /// Whether the film has nothing to show at any of the moments.
    pub fn is_empty(&self) -> bool {
        self.each.is_empty()
    }

    /// How many passages there are.
    pub fn count(&self) -> usize {
        self.each.len()
    }

    /// How many seconds each piece lasts.
    pub fn lasting(&self) -> impl Iterator<Item = f64> {
        let second = f64::from(self.film.picture().scale);
        let edges = self
            .each
            .iter()
            .flat_map(|passage| passage.edges.windows(2));
        edges.map(move |piece| (piece[1] - piece[0]) as f64 / second)
    }

    /// What a player reads before any of them.
    pub fn init(&self) -> Vec<u8> {
        self.film.init()
    }

    /// The piece at `index`, read and made now, or `None` past the last.
    pub fn piece(&self, index: usize) -> io::Result<Option<Vec<u8>>> {
        let Some((passage, nth)) = self.place(index) else {
            return Ok(None);
        };
        let mut piece = self.film.piece(passage.spans[nth])?;
        for sound in self.film.made() {
            let mut blend = self.led_to(index, sound)?;
            let frames = passage.go_on((&mut blend, sound), (&piece, nth));
            let step = piece.sounds[sound.nth].step;
            piece.sounds[sound.nth] = Heard::made(frames, step);
            *held(&self.blends[sound.nth]) = Some((index + 1, blend));
        }
        passage.put_in(&self.film, (&mut piece, nth));
        Ok(Some(piece.finished(&self.film, index as u32 + 1)))
    }

    // The passage the piece at `index` is of, and which of its pieces it is.
    fn place(&self, index: usize) -> Option<(&Passage, usize)> {
        let mut nth = index;
        for passage in &self.each {
            if nth < passage.spans.len() {
                return Some((passage, nth));
            }
            nth -= passage.spans.len();
        }
        None
    }

    // What the piece at `index` goes on from: what was heard before it, once more for
    // no seam to be heard where that was given a while ago.
    fn led_to(&self, index: usize, sound: Made<'_>) -> io::Result<Blend> {
        let ready = held(&self.blends[sound.nth]).take();
        if let Some((_, blend)) = ready.filter(|(next, _)| *next == index) {
            return Ok(blend);
        }
        let before = index.checked_sub(1);
        let Some((passage, nth)) = before.and_then(|before| self.place(before)) else {
            return Ok(sound.blend(0));
        };
        let piece = self.film.piece(passage.spans[nth])?;
        let from = passage.samples(passage.edges[nth] - passage.sooner, sound.rate());
        let mut blend = sound.blend(from.max(0) as u64);
        passage.go_on((&mut blend, sound), (&piece, nth));
        Ok(blend)
    }
}

impl Passage {
    // When it ends for whoever is shown it, and in the film.
    fn ends(&self) -> (i64, i64) {
        let end = self.edges.last().copied().unwrap_or(0);
        (end - self.sooner, end)
    }

    // The sound of the piece number `nth`, made to go on from what `blend` heard before.
    fn go_on(
        &self,
        (blend, sound): (&mut Blend, Made<'_>),
        (piece, nth): (&Piece, usize),
    ) -> Frames {
        let (begins, ends) = self.heard(sound.rate());
        let run = Run {
            heard: begins as u64..ends as u64,
            is_last: self.is_last,
        };
        let sooner = self.samples(self.sooner, sound.rate());
        let heard = &piece.sounds[sound.nth];
        let from = match heard.places[..] {
            [] => self.samples(self.edges[nth + 1], sound.rate()) - sooner,
            _ => heard.from as i64 - sooner,
        };
        let blocks = heard.places.iter();
        let blocks = blocks.filter_map(|place| piece.read.get(place.clone()));
        let frames = blend.hear(&run, (from, blocks));
        if nth + 1 < self.spans.len() {
            return frames;
        }
        frames.and(blend.end())
    }

    fn put_in(&self, film: &Film, (piece, nth): (&mut Piece, usize)) {
        if nth == 0 {
            piece.begin_anew(film.picture());
        }
        piece.end_by(self.edges[nth + 1]);
        let until = self.edges[nth + 1] - self.sooner;
        piece.show_sooner(self.sooner, (until, film.wait()));
        for (of, sound) in film
            .sounds()
            .iter()
            .enumerate()
            .filter(|(_, sound)| sound.form().is_none())
        {
            self.keep((sound, of), (piece, nth));
        }
    }

    // Has a sound that is kept as it is go with the pictures, silent where there is none.
    fn keep(&self, (sound, of): (&Sound, usize), (piece, nth): (&mut Piece, usize)) {
        let rate = sound.heard().rate();
        let (from, until) = self.heard(rate);
        piece.sounds[of].hear_sooner(self.samples(self.sooner, rate), from..until);
        let is_last = nth + 1 == self.spans.len();
        let ends = ((nth == 0).then_some(from), is_last.then_some(until));
        if let Some(silence) = sound.silence() {
            piece.fill(of, (&silence, ends));
        }
    }

    // The first of its samples for whoever hears it, and the first after it.
    fn heard(&self, rate: u32) -> (i64, i64) {
        let begins = self.edges[0] - self.sooner;
        (
            self.samples(begins, rate),
            self.samples(self.ends().0, rate),
        )
    }

    fn samples(&self, ticks: i64, rate: u32) -> i64 {
        (i128::from(ticks) * i128::from(rate) / i128::from(self.scale)) as i64
    }
}
