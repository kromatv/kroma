//! The arithmetic code the trees of a slice are written in.

mod reader;
mod states;
mod tables;
mod writer;

pub(crate) use reader::{Code, Reader};
pub(crate) use states::States;
pub(crate) use writer::{Said, Writer};

use crate::levels::{Levels, Shape, Which};

/// Goes over the trees of a slice, to read them or to write them. Every step takes
/// what is written and answers what was read, and a reader looks at nothing it is
/// given.
pub(crate) trait Coder {
    /// Whether it reads.
    const READS: bool;

    /// The next flag, whose state is the one at `at`.
    fn flag(&mut self, at: u8, is_set: bool) -> bool;

    /// The next number of `width` bits, 16 at most, which no state foresees.
    fn plain(&mut self, width: u32, number: u32) -> u32;

    /// The levels of a block of the given shape, those `which` among `levels`.
    fn levels(&mut self, shape: &Shape, levels: &mut Levels, which: Which) -> Which;
}

#[cfg(test)]
mod tests;
