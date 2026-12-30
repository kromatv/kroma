//! The samples of a plane of a picture, with room round it.

mod rows;

use crate::lanes::soon;

pub(crate) use rows::{Rows, RowsMut, eight_rows, eight_rows_mut};

/// How far round a plane others may be drawn from: as far as the widest block and what
/// is read beside it.
const ROOM: usize = 80;

#[derive(Clone, Debug, Default)]
pub(crate) struct Plane {
    pub(crate) each: Vec<i16>,
    pub(crate) stride: usize,
    pub(crate) size: [usize; 2],
    begins: usize,
}

impl Plane {
    /// One of `across` samples by `down`.
    pub(crate) fn new([across, down]: [usize; 2]) -> Self {
        let stride = across + 2 * ROOM;
        Self {
            each: vec![0; stride * (down + 2 * ROOM)],
            stride,
            size: [across, down],
            begins: ROOM * stride + ROOM,
        }
    }

    /// Where the sample `across` and `down` is.
    #[inline(always)]
    pub(crate) fn at(&self, [across, down]: [usize; 2]) -> usize {
        self.begins + down * self.stride + across
    }

    /// Where the sample at `at` is, or one that stands for it where that is too far out
    /// for a block to begin there.
    #[inline(always)]
    pub(crate) fn near(&self, at: [i32; 2]) -> usize {
        const FARTHEST: i32 = ROOM as i32 - 8;
        const WIDEST: i32 = 64;
        let held = |side: usize| {
            let last = self.size[side] as i32 + FARTHEST - WIDEST;
            (at[side].clamp(-FARTHEST, last) + ROOM as i32) as usize
        };
        held(1) * self.stride + held(0)
    }

    /// Has the processor bring `size` samples near that begin at `at`.
    #[inline(always)]
    pub(crate) fn soon(&self, at: usize, [across, down]: [usize; 2]) {
        const LINE: usize = 32;
        for column in (0..across).step_by(2 * LINE) {
            let last = (column + LINE).min(across - 1);
            let mut row = at;
            for _ in 0..down {
                soon(&self.each, row + column);
                soon(&self.each, row + last);
                row += self.stride;
            }
        }
    }

    /// Repeats the outermost samples all round the picture.
    pub(crate) fn repeat_edges(&mut self) {
        let [across, down] = self.size;
        let rows = self.each.chunks_exact_mut(self.stride).skip(ROOM);
        for row in rows.take(down) {
            let [first, last] = [row[ROOM], row[ROOM + across - 1]];
            row[..ROOM].fill(first);
            row[ROOM + across..].fill(last);
        }
        let row = |row: usize| row * self.stride..(row + 1) * self.stride;
        for nth in 0..ROOM {
            self.each.copy_within(row(ROOM), nth * self.stride);
            let after = (ROOM + down + nth) * self.stride;
            self.each.copy_within(row(ROOM + down - 1), after);
        }
    }
}
