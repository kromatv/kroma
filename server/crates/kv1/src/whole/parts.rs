use std::io;
use std::sync::Arc;

use super::Whole;
use super::marks::Mark;
use crate::cut::Tail;
use crate::piece::{Heard, Piece};

/// The parts of a file one after the other, but for what it ends with. Each is
/// read from the film in turn, and made once it was read, which may be done of
/// several at the same time.
pub struct Parts {
    whole: Arc<Whole>,
    next: Option<usize>,
    tails: Vec<(usize, Tail)>,
}

/// One part of a file, read and not made yet.
pub struct Part {
    pub(super) whole: Arc<Whole>,
    // `None` for what comes before the film.
    pub(super) read: Option<Read>,
}

pub(super) struct Read {
    pub(super) index: usize,
    pub(super) piece: Piece,
    // How each sound that is made ended in the part before it.
    pub(super) before: Vec<(usize, Tail)>,
}

impl Parts {
    /// From what a player reads before the film.
    pub(super) fn all(whole: &Arc<Whole>) -> Self {
        Self {
            whole: whole.clone(),
            next: None,
            tails: Vec::new(),
        }
    }

    /// From the part of the film at `index` on.
    pub(super) fn after(whole: &Arc<Whole>, index: usize) -> io::Result<Self> {
        let is_made = whole.makes_sound();
        let before = index
            .checked_sub(1)
            .filter(|_| is_made && index < whole.spans.len());
        let before = before.and_then(|before| whole.spans.get(before));
        let before = before.map(|span| whole.film.piece(*span)).transpose()?;
        Ok(Self {
            whole: whole.clone(),
            next: Some(index),
            tails: before.map_or_else(Vec::new, |piece| tails(whole, &piece)),
        })
    }

    /// Reads the next one. `None` once the film is at its end.
    pub fn read(&mut self) -> io::Result<Option<Part>> {
        let whole = self.whole.clone();
        let Some(index) = self.next else {
            self.next = Some(0);
            return Ok(Some(Part { whole, read: None }));
        };
        let Some(span) = whole.spans.get(index) else {
            return Ok(None);
        };
        self.next = Some(index + 1);
        let piece = whole.film.piece(*span)?;
        let before = std::mem::replace(&mut self.tails, tails(&whole, &piece));
        Ok(Some(Part {
            whole,
            read: Some(Read {
                index,
                piece,
                before,
            }),
        }))
    }
}

/// A part whose sound is made, and whose pictures are what they are in the file.
pub struct Ready {
    pub(super) whole: Arc<Whole>,
    // `None` for what comes before the film.
    pub(super) read: Option<(usize, Piece)>,
}

impl Part {
    /// Makes its sound.
    pub fn ready(self) -> Ready {
        let whole = self.whole;
        let read = self.read.map(|mut read| {
            read.convert(&whole);
            (read.index, read.piece)
        });
        Ready { whole, read }
    }

    /// The bytes of it.
    pub fn made(self) -> Vec<u8> {
        self.ready().made()
    }
}

impl Ready {
    /// The bytes of the part.
    pub fn made(self) -> Vec<u8> {
        match self.read {
            Some(read) => self.whole.written(read),
            None => self.whole.init.clone(),
        }
    }

    // Leaves out the pictures shown before the one it begins with.
    pub(super) fn begin_late(&mut self) {
        let read = self.read.iter_mut();
        read.for_each(|(index, piece)| piece.begin_late(self.whole.timing(*index)));
    }
}

impl Whole {
    // The bytes of the part at `index`, whose sounds are what they are in the file.
    pub(super) fn written(&self, (index, piece): (usize, Piece)) -> Vec<u8> {
        let edges = self.edges(index);
        let texts: Vec<_> = self.texts.iter().map(|text| text.run(edges)).collect();
        let told = (index as u32 + 1, &piece.all(), &texts[..]);
        let mut made = Vec::new();
        piece.write(&self.film, told, &mut made);
        let begins = |sound: &Heard| (!sound.places.is_empty()).then_some(sound.from);
        let mark = Mark {
            len: made.len() as u32,
            before: 0,
            heard: piece.sounds.iter().map(begins).collect(),
        };
        self.marks().note(index, mark);
        made
    }
}

impl Read {
    // Makes the sounds that are not in the file as they are in the film.
    pub(super) fn convert(&mut self, whole: &Whole) {
        let ends = self.index + 1 == whole.spans.len();
        for sound in whole.film.made() {
            let tail = self.before.iter().find(|(nth, _)| *nth == sound.nth);
            let mut converter = match tail {
                Some((_, tail)) => tail.converter(sound),
                None => sound.converter(
                    self.piece
                        .sounds
                        .get(sound.nth)
                        .map_or(0, |heard| heard.from),
                ),
            };
            self.piece.convert((sound.nth, ends), &mut converter);
        }
    }
}

// The end of each sound that is made, by its number.
fn tails(whole: &Whole, piece: &Piece) -> Vec<(usize, Tail)> {
    whole
        .film
        .made()
        .filter_map(|sound| Some((sound.nth, piece.tail(sound)?)))
        .collect()
}
