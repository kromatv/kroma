use std::io;
use std::sync::Arc;

use crate::film::Film;
use crate::fragment::{Coded, Given, Pictures, Runs, Shot, head, init};
use crate::standing::begin_anew;
use crate::track::Key;

/// Some pictures of a film, given one a second to what draws them. None of them
/// needs another to be decoded.
pub struct Stills {
    film: Arc<Film>,
    keys: Vec<Key>,
}

impl Stills {
    pub(crate) fn new(film: &Arc<Film>, moments: impl IntoIterator<Item = f64>) -> Self {
        let last_before = |moment: f64| {
            let at = (moment * f64::from(film.picture().scale)).round() as i64;
            let after = film.keys().partition_point(|key| film.shown(*key) <= at);
            film.keys().get(after.saturating_sub(1)).copied()
        };
        Self {
            keys: moments.into_iter().filter_map(last_before).collect(),
            film: film.clone(),
        }
    }

    /// How many there are.
    pub fn len(&self) -> usize {
        self.keys.len()
    }

    /// Whether there are none.
    pub fn is_empty(&self) -> bool {
        self.keys.is_empty()
    }

    /// Leaves each picture there once, in the order they are shown, and tells how many
    /// of the moments asked for each was the one of.
    pub fn once_each(&mut self) -> Vec<usize> {
        let same = self.keys.chunk_by(|one, next| one == next);
        let moments = same.map(<[Key]>::len).collect();
        self.keys.dedup();
        moments
    }

    /// Whether one decoder can be given them all, one after another. Those that lean
    /// on another, as half of one does, are each given to a decoder of their own.
    pub fn are_a_film(&self) -> io::Result<bool> {
        for key in &self.keys {
            if !self.film.can_begin_anew(*key)? {
                return Ok(false);
            }
        }
        Ok(true)
    }

    /// What is read before any of them.
    pub fn init(&self) -> Vec<u8> {
        init(&Given {
            picture: self.film.picture(),
            anew: None,
            sounds: Vec::new(),
            texts: Vec::new(),
            lasting: None,
        })
    }

    /// The one at `index`, read now, or `None` past the last.
    pub fn still(&self, index: usize) -> io::Result<Option<Vec<u8>>> {
        let Some(key) = self.keys.get(index) else {
            return Ok(None);
        };
        let all = (usize::MAX, &mut Vec::new());
        let mut picture = self.film.picture_at(*key, all)?;
        begin_anew(self.film.picture(), &mut picture);
        let second = i64::from(self.film.picture().scale);
        let from = index as i64 * second;
        let shot = Shot {
            decoded: from,
            shown: from,
            is_key: true,
            len: picture.len() as u32,
        };
        let pictures = Pictures {
            coded: Coded::default(),
            each: vec![shot],
            until: from + second,
        };
        let runs = Runs {
            pictures: &pictures,
            sounds: &[],
            texts: &[],
        };
        let mut still = head(index as u32 + 1, &runs);
        still.extend(picture);
        Ok(Some(still))
    }
}
