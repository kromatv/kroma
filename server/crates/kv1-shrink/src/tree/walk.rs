use super::beside::Beside;
use super::{Around, Square, Tree};
use crate::levels::{LevelCoder, Shapes};
use crate::sets::{Head, OfFilm, OfPictures};

const IS_SPLIT: u8 = 2;

/// What the trees of a slice are written by.
#[derive(Clone, Copy)]
pub(crate) struct Rules<'a> {
    pub(crate) film: &'a OfFilm,
    pub(crate) pictures: &'a OfPictures,
    pub(crate) head: &'a Head,
    pub(crate) shapes: &'a Shapes,
    /// Whether the offsets of the luma, and those of the chroma, are written again.
    pub(crate) offsets_left: [bool; 2],
}

/// Goes over all that is written of a tree.
pub(crate) struct Walk<'a, C> {
    pub(crate) coder: &'a mut C,
    pub(crate) beside: &'a mut Beside,
    pub(crate) tree: &'a mut Tree,
    pub(crate) rules: Rules<'a>,
}

impl<C: LevelCoder> Walk<'_, C> {
    /// Goes over the tree that lies `at` among those of its picture, with those
    /// `around` it.
    pub(crate) fn tree(&mut self, at: [usize; 2], around: Around) {
        let size = self.rules.film.blocks[1];
        self.beside.around(around);
        self.offsets(around);
        self.square(Square {
            at: at.map(|at| (at << size) as i16),
            size: size as u8,
            depth: 0,
        });
    }

    fn square(&mut self, square: Square) {
        let is_split = self.is_split(square);
        let whole = self.rules.film.blocks[1];
        if self
            .rules
            .pictures
            .varies
            .is_some_and(|splits| u32::from(square.size) + splits >= whole)
        {
            self.beside.begin_group(square);
        }
        if !is_split {
            return self.block(square);
        }
        for quarter in square.quarters() {
            if self.holds(quarter.at) {
                self.square(quarter);
            }
        }
    }

    fn holds(&self, at: [i16; 2]) -> bool {
        let [across, down] = self.rules.film.size;
        i32::from(at[0]) < across && i32::from(at[1]) < down
    }

    #[inline(always)]
    fn is_split(&mut self, square: Square) -> bool {
        if u32::from(square.size) <= self.rules.film.blocks[0] {
            return false;
        }
        let last = square.at.map(|at| at + (1 << square.size) - 1);
        if !self.holds(last) {
            return true;
        }
        let is_split =
            !C::READS && self.tree.blocks[self.tree.next.block].square.size < square.size;
        self.coder
            .flag(IS_SPLIT + self.beside.smaller(square), is_split)
    }

    /// The next number up to `most` that is told by how many flags are set before one
    /// that is not.
    #[inline(always)]
    pub(super) fn count(&mut self, most: u32, number: u32) -> u32 {
        let mut count = 0;
        while count < most && self.bit(count < number) {
            count += 1;
        }
        count
    }

    /// The next flag no state foresees.
    #[inline(always)]
    pub(super) fn bit(&mut self, is_set: bool) -> bool {
        self.coder.plain(1, u32::from(is_set)) == 1
    }

    /// The next number, told by how many bits it takes over `width` and by them.
    #[inline(always)]
    pub(super) fn grown(&mut self, width: u32, number: u32) -> u32 {
        const WIDEST: u32 = 16;
        let mut width = width;
        let mut below = 0;
        while width < WIDEST && self.bit(number.wrapping_sub(below) >= 1 << width) {
            below += 1 << width;
            width += 1;
        }
        if width == 0 {
            return below;
        }
        below + self.coder.plain(width, number.wrapping_sub(below))
    }
}
