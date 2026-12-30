use std::ops::Range;

use crate::mp4;
use crate::standing::starts_anew;
use crate::track::{Codec, Track};

use crate::piece::Drawn;

/// Pictures of a film that another program drew anew, one after the other: an MP4 of
/// H.264 cut in fragments, whose pictures are decoded in the order they are shown in.
pub struct Redrawn {
    track: Track,
    film: Vec<u8>,
    pictures: Vec<Range<usize>>,
    taken: usize,
}

impl Redrawn {
    /// `None` where `film` is no such MP4, or not all of it.
    pub fn read(film: Vec<u8>) -> Option<Self> {
        let (track, pictures) = mp4::pictures(&film)?;
        let is_known = track.codec == Codec::H264 && !track.config.is_empty();
        is_known.then_some(Self {
            track,
            film,
            pictures,
            taken: 0,
        })
    }

    pub(super) fn track(&self) -> &Track {
        &self.track
    }

    /// The next `count` pictures. `None` where a decoder cannot begin with the first of
    /// them, or with the one after them.
    pub(super) fn next(&mut self, count: usize) -> Option<Vec<Drawn<'_>>> {
        let taken = self.taken..self.taken.checked_add(count)?;
        self.taken = taken.end;
        let after = self.pictures.get(taken.end);
        let is_cut = after.is_none_or(|picture| self.begins(picture));
        let pictures = self.pictures.get(taken)?;
        let drawn: Vec<_> = pictures
            .iter()
            .map(|picture| (self.begins(picture), &self.film[picture.clone()]))
            .collect();
        let is_begun = drawn.first().is_some_and(|(is_key, _)| *is_key);
        (is_begun && is_cut).then_some(drawn)
    }

    fn begins(&self, picture: &Range<usize>) -> bool {
        starts_anew(&self.track, &self.film[picture.clone()])
    }
}

#[cfg(test)]
mod tests;
