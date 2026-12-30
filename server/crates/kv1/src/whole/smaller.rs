use std::io;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::Arc;

use kv1_shrink::{Effort, Room, Shrinker};

use super::parts::Read;
use super::{Part, Text, Whole};
use crate::film::Film;
use crate::piece::Heard;
use crate::track::{Codec, Track};

impl Whole {
    /// The film as a file whose pictures [can be made smaller](Part::shrink), part by
    /// part, on the way into it. `None` where they are neither H.264 nor H.265, or may be
    /// coded in a way that is not known here. How long the file is comes out once it was made.
    pub fn smaller(film: Arc<Film>, texts: Vec<Text>) -> Option<Arc<Self>> {
        let picture = film.picture();
        let shrinker = match picture.codec {
            _ if !picture.prefix.is_empty() => return None,
            Codec::H264 => Shrinker::of_h264(&picture.config)?,
            Codec::H265 => Shrinker::of_h265(&picture.config)?,
            _ => return None,
        };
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
    /// Makes its pictures smaller with so much effort, in a `room` the next one can be made
    /// in. Answers whether they are: a part that is not understood to its end stays as it is.
    pub fn shrink(&mut self, room: &mut Room, effort: Effort) -> bool {
        let Some((read, shrinker)) = self.read.as_mut().zip(self.whole.shrinker.as_ref()) else {
            return false;
        };
        unharmed(room, |room| read.piece.shrink(shrinker, (room, effort)))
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

/// A part whose pictures stay as they are, and take no memory until it is made.
pub struct Aside {
    whole: Arc<Whole>,
    read: Option<(usize, Vec<Heard>)>,
}

impl Part {
    /// Makes its sound, and gives back the memory its pictures take. They are read again
    /// for it to be [made](Aside::made), which is little work then.
    pub fn set_aside(self) -> Aside {
        let whole = self.whole;
        let heard = |mut read: Read| {
            read.convert(&whole);
            (read.index, read.piece.sounds)
        };
        let read = self.read.map(heard);
        Aside { whole, read }
    }
}

impl Aside {
    /// How many bytes its sound has.
    pub fn weight(&self) -> usize {
        let sounds = self.read.iter().flat_map(|(_, sounds)| sounds);
        let places = sounds.flat_map(|sound| &sound.places);
        places.map(|place| place.len()).sum()
    }

    /// The bytes of the part, as [`Part::made`] says them.
    pub fn made(self) -> io::Result<Vec<u8>> {
        let whole = self.whole;
        let Some((index, sounds)) = self.read else {
            return Ok(whole.init.clone());
        };
        let mut piece = whole.film.piece(whole.spans[index])?;
        piece.sounds = sounds;
        Ok(whole.written((index, piece)))
    }
}

// What `shrink` answers, or `false` where it came to no end: the room it was in is made
// anew.
fn unharmed(room: &mut Room, shrink: impl FnOnce(&mut Room) -> bool) -> bool {
    let shrunk = catch_unwind(AssertUnwindSafe(|| shrink(room)));
    shrunk.unwrap_or_else(|_| {
        *room = Room::default();
        false
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_part_that_comes_to_no_end_is_left_as_it_is() {
        let mut room = Room::default();

        assert!(unharmed(&mut room, |_| true));
        assert!(!unharmed(&mut room, |_| panic!("on purpose")));
    }
}
