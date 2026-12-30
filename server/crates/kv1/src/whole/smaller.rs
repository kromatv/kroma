use std::io;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::Arc;

use kv1_shrink::{Effort, Room, Shrinker};

use super::parts::Read;
use super::{Part, Ready, Redrawn, Text, Ways, Whole};
use crate::film::Film;
use crate::mp4::colors;
use crate::piece::{Heard, Piece};
use crate::track::{Codec, Track};

impl Whole {
    /// The film as a file whose pictures [can be made smaller](Part::shrink), part by
    /// part, on the way into it. `None` where they are neither H.264 nor H.265, or may be
    /// coded in a way that is not known here. How long the file is comes out once it was made.
    pub fn smaller(film: Arc<Film>, texts: Vec<Text>) -> Option<Arc<Self>> {
        Self::made_smaller((film, texts), None)
    }

    /// The same for an H.265 film some parts of which may be [drawn anew](super::Seam::redrawn)
    /// by whoever drew `anew`, and in the same way.
    pub fn smaller_or_redrawn(
        film: Arc<Film>,
        texts: Vec<Text>,
        anew: &Redrawn,
    ) -> Option<Arc<Self>> {
        Self::made_smaller((film, texts), Some(anew))
    }

    fn made_smaller(
        (film, texts): (Arc<Film>, Vec<Text>),
        anew: Option<&Redrawn>,
    ) -> Option<Arc<Self>> {
        let picture = film.picture();
        let shrinker = match picture.codec {
            _ if !picture.prefix.is_empty() => return None,
            Codec::H264 => Shrinker::of_h264(&picture.config)?,
            Codec::H265 => Shrinker::of_h265(&picture.config)?,
            _ => return None,
        };
        let ways = Ways {
            picture: Track {
                config: shrinker.record().to_vec(),
                ..picture.clone()
            },
            anew: anew
                .filter(|_| picture.codec == Codec::H265)
                .map(|anew| in_the_same_colors(anew.track(), picture)),
            shrinker: Some(shrinker),
        };
        Some(Arc::new(Self::of(film, texts, ways)))
    }

    /// Whether some of its parts may be drawn anew.
    pub fn takes_redrawn(&self) -> bool {
        self.anew.is_some()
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
    /// in. Answers whether they are: a part that is not understood to its end stays as it is,
    /// and so does one that would hardly weigh less.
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
    pub(super) whole: Arc<Whole>,
    // Where it is, and its sound.
    pub(super) read: Option<(usize, Vec<Heard>)>,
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
        self.read.as_ref().map_or(0, |(_, sounds)| weight(sounds))
    }

    pub(super) fn index(&self) -> Option<usize> {
        self.read.as_ref().map(|(index, _)| *index)
    }

    // The bytes of the part at `index` with its sound beside other pictures.
    pub(super) fn made_of(self, (index, mut piece): (usize, Piece)) -> Vec<u8> {
        piece.sounds = self.read.map_or_else(Vec::new, |(_, sounds)| sounds);
        self.whole.written((index, piece))
    }

    /// The part with its pictures read again.
    pub fn ready(self) -> io::Result<Ready> {
        let whole = self.whole;
        let read = self.read.map(|(index, sounds)| {
            let mut piece = whole.film.piece(whole.spans[index])?;
            piece.sounds = sounds;
            io::Result::Ok((index, piece))
        });
        let read = read.transpose()?;
        Ok(Ready { whole, read })
    }

    /// The bytes of the part, as [`Part::made`] says them.
    pub fn made(self) -> io::Result<Vec<u8>> {
        Ok(self.ready()?.made())
    }
}

impl Ready {
    /// How many bytes its pictures and its sound have.
    pub fn weight(&self) -> usize {
        let read = self.read.as_ref();
        read.map_or(0, |(_, piece)| piece.weight() + weight(&piece.sounds))
    }
}

fn weight(sounds: &[Heard]) -> usize {
    let places = sounds.iter().flat_map(|sound| &sound.places);
    places.map(|place| place.len()).sum()
}

// A film that does not tell its colors has those of every other one in high definition,
// which a player may not guess of a smaller picture.
fn in_the_same_colors(anew: &Track, film: &Track) -> Track {
    const USUAL: &[u8] = b"\0\0\0\x13colrnclx\0\x01\0\x01\0\x01\0";
    let colors = match colors(&anew.described) {
        Some(_) => &[],
        None => colors(&film.described).unwrap_or(USUAL),
    };
    Track {
        described: [&anew.described, colors].concat(),
        ..anew.clone()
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
mod tests;
