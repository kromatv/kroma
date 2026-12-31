use std::io;
use std::sync::Arc;

use crate::film::Film;
use crate::piece::Piece;
use crate::showing::Showing;
use crate::wanted::Sound;

const LOOK_BACK: usize = 4;

/// Passages of a film, given to a player as one short film: what is between them is
/// not there, and nothing tells a decoder that it was.
pub struct Passages {
    film: Arc<Film>,
    each: Vec<Passage>,
}

struct Passage {
    showing: Showing,
    /// When each of its pieces begins in the film, and when the last ends.
    edges: Vec<i64>,
    /// How much sooner than in the film it is shown.
    sooner: i64,
    /// How many ticks of the clock of the picture make a second.
    scale: u32,
}

impl Film {
    /// A passage of `seconds` or a little more round each of `moments`, which are in
    /// seconds and in their order. Each begins with the last picture by then a player
    /// can begin with. One whose moment has none near before it is left out, and so is
    /// one that would show again what the one before it did.
    pub fn passages(
        self: &Arc<Self>,
        moments: impl IntoIterator<Item = f64>,
        seconds: f64,
    ) -> io::Result<Passages> {
        let mut each: Vec<Passage> = Vec::new();
        for moment in moments {
            let Some(first) = self.beginning_by(moment)? else {
                continue;
            };
            let (shown, seen) = each.last().map_or((0, 0), Passage::ends);
            let showing = Showing::passage(self, first, seconds);
            let edges = showing.edges()?;
            if edges[0] >= seen {
                each.push(Passage {
                    sooner: edges[0] - shown,
                    scale: self.picture().scale,
                    showing,
                    edges,
                });
            }
        }
        Ok(Passages {
            film: self.clone(),
            each,
        })
    }

    fn beginning_by(&self, moment: f64) -> io::Result<Option<usize>> {
        let at = (moment * f64::from(self.picture().scale)).round() as i64;
        let after = self.keys().partition_point(|key| self.shown(*key) <= at);
        for index in (0..after).rev().take(LOOK_BACK) {
            let key = self.keys()[index];
            if self.begins_well(key)? && self.starts_anew(key)? {
                return Ok(Some(index));
            }
        }
        Ok(None)
    }
}

impl Passages {
    /// How many pieces they are cut in.
    pub fn len(&self) -> usize {
        self.each.iter().map(|passage| passage.showing.len()).sum()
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
        let edges = self.each.iter().flat_map(|passage| passage.edges.windows(2));
        edges.map(move |piece| (piece[1] - piece[0]) as f64 / second)
    }

    /// What a player reads before any of them.
    pub fn init(&self) -> Vec<u8> {
        self.film.init()
    }

    /// The piece at `index`, read and made now, or `None` past the last.
    pub fn piece(&self, index: usize) -> io::Result<Option<Vec<u8>>> {
        let mut nth = index;
        for passage in &self.each {
            if nth < passage.showing.len() {
                let piece = passage.piece(&self.film, nth)?;
                return Ok(piece.map(|piece| piece.finished(&self.film, index as u32 + 1)));
            }
            nth -= passage.showing.len();
        }
        Ok(None)
    }
}

impl Passage {
    // When it ends for whoever is shown it, and in the film.
    fn ends(&self) -> (i64, i64) {
        let end = self.edges.last().copied().unwrap_or(0);
        (end - self.sooner, end)
    }

    fn piece(&self, film: &Film, nth: usize) -> io::Result<Option<Piece>> {
        let read = self.showing.read(nth)?;
        Ok(read.map(|piece| self.put_in(film, (piece, nth))))
    }

    fn put_in(&self, film: &Film, (mut piece, nth): (Piece, usize)) -> Piece {
        if nth == 0 {
            piece.begin_anew(film.picture());
        }
        let until = self.edges[nth + 1] - self.sooner;
        piece.show_sooner(self.sooner, (until, film.wait()));
        for (of, sound) in film.sounds().iter().enumerate() {
            self.hear((sound, of), (&mut piece, nth));
        }
        piece
    }

    fn hear(&self, (sound, of): (&Sound, usize), (piece, nth): (&mut Piece, usize)) {
        let rate = i128::from(sound.heard().rate());
        let scale = i128::from(self.scale);
        let samples = |ticks: i64| (i128::from(ticks) * rate / scale) as i64;
        let (from, until) = (self.edges[0] - self.sooner, self.ends().0);
        let (from, until) = (samples(from), samples(until));
        if let Some(heard) = piece.sounds.get_mut(of) {
            heard.hear_sooner(samples(self.sooner), from..until);
        }
        let is_last = nth + 1 == self.showing.len();
        let ends = ((nth == 0).then_some(from), is_last.then_some(until));
        if let Some(silence) = sound.silence() {
            piece.fill(of, (&silence, ends));
        }
    }
}
