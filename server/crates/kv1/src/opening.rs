use std::sync::Arc;

use crate::film::Film;
use crate::piece::{Piece, Share};
use crate::wanted::Sound;

/// The first seconds of a film in small pieces, read once and written each time one
/// is asked for.
pub struct Opening {
    film: Arc<Film>,
    cut: i64,
    ticks: Vec<f64>,
    read: Vec<Piece>,
    shares: Vec<(usize, Share)>,
}

impl Opening {
    pub(crate) fn new(film: &Arc<Film>, seconds: f64) -> Self {
        let scale = f64::from(film.picture().scale);
        let ticks = |sound: &Sound| scale / f64::from(sound.track().rate);
        Self {
            cut: (seconds * scale).round() as i64,
            ticks: film.sounds().iter().map(ticks).collect(),
            film: film.clone(),
            read: Vec::new(),
            shares: Vec::new(),
        }
    }

    /// Cuts `piece`, which comes after those it has, until there are `count`.
    pub(crate) fn go_on(&mut self, piece: Piece, count: usize) {
        let left = count.saturating_sub(self.shares.len());
        let shares = piece.shares(self.cut, &self.ticks);
        let of = self.read.len();
        self.shares
            .extend(shares.into_iter().take(left).map(|share| (of, share)));
        self.read.push(piece);
    }

    /// How many pieces it has.
    pub fn len(&self) -> usize {
        self.shares.len()
    }

    /// Whether it has none.
    pub fn is_empty(&self) -> bool {
        self.shares.is_empty()
    }

    /// How many seconds each piece lasts.
    pub fn lasting(&self) -> impl Iterator<Item = f64> + '_ {
        let scale = f64::from(self.film.picture().scale);
        self.shares
            .iter()
            .map(move |(of, share)| self.read[*of].lasting(share) as f64 / scale)
    }

    /// The piece at `index`, or `None` past the last.
    pub fn piece(&self, index: usize) -> Option<Vec<u8>> {
        let (of, share) = self.shares.get(index)?;
        Some(self.read[*of].written(&self.film, (index as u32 + 1, share)))
    }
}
