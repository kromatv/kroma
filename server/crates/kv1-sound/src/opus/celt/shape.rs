use std::ops::Range;

use super::tables::EDGES;

/// What a frame holds.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Shape {
    pub(crate) bands: Range<usize>,
    /// It lasts 2 to the power of this times the shortest, which is 120 samples.
    pub(crate) size: usize,
    pub(crate) channels: usize,
}

impl Shape {
    pub(super) fn lasting(&self) -> usize {
        120 << self.size
    }

    /// How many lines of the shortest frame `band` is wide.
    pub(super) fn width(&self, band: usize) -> i32 {
        (EDGES[band + 1] - EDGES[band]) as i32
    }

    pub(super) fn lines(&self, band: usize) -> Range<usize> {
        EDGES[band] << self.size..EDGES[band + 1] << self.size
    }
}
