use super::{From, Rect};
use crate::plane::Rows;

/// Where a part comes from, and how far between two samples across and down, in quarters.
#[derive(Clone, Copy)]
pub(crate) struct Source<'a> {
    from: &'a [i16],
    pub(crate) stride: usize,
    /// Where the whole sample before its first one lies.
    pub(crate) begins: usize,
    pub(crate) parts: [usize; 2],
}

impl<'a> Source<'a> {
    #[inline(always)]
    pub(crate) fn new(from: &From<'a>, part: Rect) -> Self {
        let vector = from.vector.map(i32::from);
        let at = [0, 1].map(|side| part.at[side] as i32 + (vector[side] >> 2));
        Self {
            from: &from.plane.each,
            stride: from.plane.stride,
            begins: from.plane.near(at),
            parts: vector.map(|vector| (vector & 3) as usize),
        }
    }

    /// The samples of `count` rows from `at` on.
    #[inline(always)]
    pub(crate) fn rows<const WIDE: usize>(&self, at: usize, count: usize) -> Rows<'a, WIDE> {
        Rows::new(self.from, (at, self.stride), count)
    }
}
