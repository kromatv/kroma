use super::{From, Rect};
use crate::plane::{Plane, Rows};

/// Where a part comes from, and how far between two samples across and down.
#[derive(Clone, Copy)]
pub(crate) struct Source<'a> {
    from: &'a [i16],
    pub(crate) stride: usize,
    /// Where the whole sample before its first one lies.
    pub(crate) begins: usize,
    pub(crate) parts: [usize; 2],
}

impl<'a> Source<'a> {
    /// By a vector that tells `1 << fine` steps between two samples.
    #[inline(always)]
    pub(crate) fn new(from: &From<'a>, part: Rect, fine: u32) -> Self {
        let first = &from.planes[0];
        let vector = from.vector.map(i32::from);
        let at = [0, 1].map(|side| part.at[side] as i32 + (vector[side] >> fine));
        Self {
            from: &first.each,
            stride: first.stride,
            begins: first.near(at),
            parts: vector.map(|vector| (vector & ((1 << fine) - 1)) as usize),
        }
    }

    /// Where the same part of another plane, as large as the first, comes from.
    #[inline(always)]
    pub(crate) fn of(self, plane: &'a Plane) -> Self {
        Self {
            from: &plane.each,
            ..self
        }
    }

    /// The samples of `count` rows from `at` on.
    #[inline(always)]
    pub(crate) fn rows<const WIDE: usize>(&self, at: usize, count: usize) -> Rows<'a, WIDE> {
        Rows::new(self.from, (at, self.stride), count)
    }
}
