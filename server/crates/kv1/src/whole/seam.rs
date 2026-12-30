use std::io;
use std::ops::Range;
use std::sync::Arc;

use super::{Aside, Part, Ready, Redrawn, Whole};
use crate::piece::Piece;
use crate::source::Span;

// Where the number of a part is in it.
const NUMBERED: Range<usize> = 20..24;

/// Puts the parts of a file together, some of them [drawn anew](Redrawn). The pictures
/// shown before the one a part begins with lean on the part before it, which a decoder
/// has forgotten once the film goes on coded in another way. So a part that is drawn anew
/// has those of the next one, which goes without, and those of its own come before it as
/// the film has them. The parts are numbered here, one after the other: a player stops at
/// a number that is missing.
pub struct Seam {
    whole: Arc<Whole>,
    is_redrawn: bool,
    number: u32,
}

impl Part {
    /// When the picture it begins with is shown, in seconds on the clock of the film's
    /// file, and when the next part's is where there is one.
    pub fn times(&self) -> (f64, Option<f64>) {
        let film = &self.whole.film;
        let span = self.read.as_ref().map(|read| self.whole.spans[read.index]);
        let Span { from, until } = span.unwrap_or(Span {
            from: None,
            until: None,
        });
        let second = f64::from(film.picture().scale);
        let from = from.or_else(|| film.keys().first().copied());
        let [from, until] = [from, until].map(|key| key.map(|key| key.time as f64 / second));
        (from.unwrap_or_default(), until)
    }
}

impl Seam {
    /// For the parts of `whole` from the first one on.
    pub fn new(whole: &Arc<Whole>) -> Self {
        Self {
            whole: whole.clone(),
            is_redrawn: false,
            number: 0,
        }
    }

    /// The bytes of a part that was `made` already, which none drawn anew comes before.
    pub fn made(&mut self, mut made: Vec<u8>) -> Vec<u8> {
        if made.get(4..8) == Some(b"moof") {
            self.number += 1;
            made[NUMBERED].copy_from_slice(&self.number.to_be_bytes());
        }
        made
    }

    /// The bytes of a part that has pictures of the film.
    pub fn own(&mut self, mut part: Ready) -> Vec<u8> {
        if std::mem::take(&mut self.is_redrawn) {
            part.begin_late();
        }
        self.made(part.made())
    }

    /// The bytes of a part drawn `anew`, with the next pictures of it, and those that go
    /// before it. Where the pictures are not the ones of the part it stays as the film
    /// has it.
    pub fn redrawn(&mut self, part: Aside, anew: Option<&mut Redrawn>) -> io::Result<Vec<u8>> {
        let drawn = match (part.index(), anew) {
            (Some(index), Some(anew)) => self.whole.draw(index, anew)?,
            _ => None,
        };
        let Some((index, piece)) = drawn else {
            return Ok(self.own(part.ready()?));
        };
        let mut bytes = Vec::new();
        if !std::mem::replace(&mut self.is_redrawn, true) {
            let early = self.whole.early(index)?;
            bytes = self.made(early);
        }
        bytes.append(&mut self.made(part.made_of((index, piece))));
        Ok(bytes)
    }
}

impl Whole {
    /// Before which picture the part at `index` ends, and how long before it is shown a
    /// picture is decoded.
    pub(super) fn timing(&self, index: usize) -> (Option<i64>, i64) {
        let until = self.spans[index].until;
        (until.map(|until| self.film.shown(until)), self.film.wait())
    }

    // The part at `index` drawn anew: what is shown from the picture it begins with on
    // to the one the next part does.
    fn draw(&self, index: usize, anew: &mut Redrawn) -> io::Result<Option<(usize, Piece)>> {
        let mut piece = self.film.piece(self.spans[index])?;
        let (_, mut times) = piece.early_and_late();
        if let Some(next) = self.spans.get(index + 1) {
            times.extend(self.film.piece(*next)?.early_and_late().0);
        }
        times.sort_unstable();
        let is_told = self
            .anew
            .as_ref()
            .is_some_and(|told| told.config == anew.track().config);
        let Some(drawn) = anew.next(times.len()).filter(|_| is_told) else {
            return Ok(None);
        };
        piece.draw_anew(&drawn, (&times, self.timing(index)));
        Ok(Some((index, piece)))
    }

    // The pictures shown before the one the part at `index` begins with, and that one,
    // which they lean on too.
    fn early(&self, index: usize) -> io::Result<Vec<u8>> {
        let mut piece = self.film.piece(self.spans[index])?;
        let mut made = Vec::new();
        if let Some(share) = piece.end_early(self.film.wait()) {
            piece.write(&self.film, (0, &share, &[]), &mut made);
            self.marks().put_before(index, made.len() as u32);
        }
        Ok(made)
    }
}
