//! What a slice says of each square, read or written step by step.

mod held;
mod kinds;
mod near;
mod parts;

pub(crate) use near::Near;

use super::block::{Block, Cut, Face, Moves};
use super::levels::{LevelCoder, Levels};
use super::sets::{Head, OfFilm, OfPictures};
use crate::sets::Kind;

/// What the squares of a slice are read by.
#[derive(Clone, Copy)]
pub(crate) struct Rules<'a> {
    pub(crate) film: &'a OfFilm,
    pub(crate) pictures: &'a OfPictures,
    pub(crate) head: &'a Head,
}

/// Goes over the squares of a slice.
pub(crate) struct Walk<'a, C> {
    pub(crate) coder: &'a mut C,
    pub(crate) near: &'a mut Near,
    pub(crate) rules: Rules<'a>,
}

impl<C: LevelCoder> Walk<'_, C> {
    /// Reads or writes the square in `column`. `None` where it is one that is not known
    /// here.
    pub(crate) fn square(
        &mut self,
        column: usize,
        (block, levels): (&mut Block, &mut Levels),
    ) -> Option<()> {
        self.near.go_to(column);
        if self.is_skipped(block) {
            self.coarseness(block)?;
            self.near.pass(column, block);
            return Some(());
        }
        self.kind(block)?;
        self.drawing(block)?;
        self.held(block);
        self.near.begin(block.is_alone());
        self.coarseness(block)?;
        self.levels(block, levels);
        self.near.pass(column, block);
        Some(())
    }

    /// What a square is drawn from.
    fn drawing(&mut self, block: &mut Block) -> Option<()> {
        match block.face {
            Face::Moved => return self.parts(block),
            Face::Small => self.small(block),
            Face::Whole(_) => {}
        }
        self.chroma_way(block);
        Some(())
    }

    /// Whether the slice ends after a square.
    pub(crate) fn ends(&mut self, is_last: bool) -> bool {
        self.coder.ends(is_last)
    }

    fn is_skipped(&mut self, block: &mut Block) -> bool {
        const IS_SKIPPED: [usize; 2] = [11, 24];
        let from = match self.rules.head.kind {
            Kind::Alone => return false,
            Kind::One => IS_SKIPPED[0],
            Kind::Both => IS_SKIPPED[1],
        };
        let more = self.near.count(|of| of.is_there && !of.is_skipped);
        block.is_skipped = self.coder.flag(from + more, block.is_skipped);
        if C::READS && block.is_skipped {
            let lists = u8::from(from == IS_SKIPPED[0]);
            block.moves = Moves::of(Cut::Whole, [lists; 2]);
        }
        block.is_skipped
    }
}
