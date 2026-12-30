use std::io;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::Arc;

use kv1_shrink::{Room, Shrinker};

use super::{Part, Text, Whole};
use crate::film::Film;
use crate::track::{Codec, Track};

impl Whole {
    /// The film as a file whose pictures [can be made smaller](Part::shrink), part by
    /// part, on the way into it. `None` where they are not H.265, or may be coded in a
    /// way that is not known here. How long the file is comes out once it was made.
    pub fn smaller(film: Arc<Film>, texts: Vec<Text>) -> Option<Arc<Self>> {
        let picture = film.picture();
        if picture.codec != Codec::H265 || !picture.prefix.is_empty() {
            return None;
        }
        let shrinker = Shrinker::new(&picture.config)?;
        let picture = Track {
            config: shrinker.record().to_vec(),
            ..picture.clone()
        };
        Some(Arc::new(Self::of(film, texts, (&picture, Some(shrinker)))))
    }

    /// Whether the pictures in the middle of the film say that they can be made
    /// smaller.
    pub fn can_be_smaller(&self) -> io::Result<bool> {
        let middle = self.spans.get(self.spans.len() / 2);
        let (Some(shrinker), Some(span)) = (&self.shrinker, middle) else {
            return Ok(false);
        };
        let piece = self.film.piece(*span)?;
        Ok(piece
            .each_picture()
            .is_some_and(|pictures| shrinker.knows(&pictures)))
    }

    /// How many seconds the film lasts.
    pub fn seconds(&self) -> f64 {
        self.film.seconds()
    }
}

impl Part {
    /// Makes its pictures smaller, in a `room` the next one can be made in. Answers
    /// whether they are: a part that is not understood to its end stays as it is.
    pub fn shrink(&mut self, room: &mut Room) -> bool {
        let Some((read, shrinker)) = self.read.as_mut().zip(self.whole.shrinker.as_ref()) else {
            return false;
        };
        let shrunk = catch_unwind(AssertUnwindSafe(|| read.piece.shrink(shrinker, room)));
        shrunk.unwrap_or_else(|_| {
            *room = Room::default();
            false
        })
    }

    /// How many seconds of film it is, and how many bytes its pictures have.
    pub fn weight(&self) -> (f64, usize) {
        let Some(read) = &self.read else {
            return (0.0, 0);
        };
        let (from, until) = self.whole.edges(read.index);
        ((until - from) as f64 / 1000.0, read.piece.weight())
    }
}
