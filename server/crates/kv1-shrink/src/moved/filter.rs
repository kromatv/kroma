use super::{FINE, From, Rect, Source};
use crate::lanes::Eight;
use crate::plane::{Plane, Rows};

/// The most rows a part has.
const HIGHEST: usize = 64;
/// The most rows a filter reaches beside the one it is for.
const FARTHEST: usize = 7;

/// How what lies between two samples of a plane is found.
pub(crate) trait Filter {
    /// How many samples it reaches beside the one it is for.
    const REACH: usize;
    /// How many steps there are from one sample to the next, as an exponent.
    const STEPS: u32;

    /// Filters rows of samples along themselves, each from the first it reaches on, for
    /// as many steps as `by` says, and leaves out as many bits.
    fn along(to: &mut [Eight], from: Rows<16>, by: (usize, i32));

    /// Filters rows of samples along their columns.
    fn down(to: &mut [Eight], rows: &[Eight], by: (usize, i32));

    /// Filters rows of [`FINE`] bits, `woven` two by two, along their columns, for as
    /// many `steps`.
    fn under(to: &mut [Eight], woven: &[[Eight; 2]], steps: usize);
}

/// Eight columns of a part.
pub(super) struct Strip {
    pub(super) rows: [Eight; HIGHEST],
}

/// Eight columns before they are filtered along themselves, and the same rows woven two
/// by two.
pub(super) struct Between {
    rows: [Eight; HIGHEST + FARTHEST],
    woven: [[Eight; 2]; HIGHEST + FARTHEST - 1],
}

/// Where a part comes from, and how many bits its samples have.
#[derive(Clone, Copy)]
pub(super) struct Way<'a> {
    source: Source<'a>,
    depth: i32,
}

impl Default for Strip {
    fn default() -> Self {
        Self {
            rows: [Eight::all(0); HIGHEST],
        }
    }
}

impl Default for Between {
    fn default() -> Self {
        Self {
            rows: [Eight::all(0); HIGHEST + FARTHEST],
            woven: [[Eight::all(0); 2]; HIGHEST + FARTHEST - 1],
        }
    }
}

impl<'a> Way<'a> {
    #[inline(always)]
    pub(super) fn new<F: Filter>(from: &From<'a>, part: Rect, depth: i32) -> Self {
        Self {
            source: Source::new(from, part, F::STEPS),
            depth,
        }
    }

    /// The same for another plane as large as the first.
    #[inline(always)]
    pub(super) fn of(self, plane: &'a Plane) -> Self {
        Self {
            source: self.source.of(plane),
            ..self
        }
    }

    /// The largest sample there is.
    #[inline(always)]
    pub(super) fn most(&self) -> Eight {
        Eight::all((1 << self.depth) - 1)
    }

    /// Whether it moves by whole samples.
    #[inline(always)]
    pub(super) fn is_whole(&self) -> bool {
        self.source.parts == [0; 2]
    }

    /// The first `count` rows it comes from, from `before` samples before its first on.
    #[inline(always)]
    pub(super) fn rows<const WIDE: usize>(
        &self,
        before: usize,
        (column, count): (usize, usize),
    ) -> Rows<'a, WIDE> {
        self.source
            .rows(self.source.begins + column - before, count)
    }

    /// Finds the first `high` rows of the eight columns from `column` on, of [`FINE`]
    /// bits.
    pub(super) fn strip<F: Filter>(
        &self,
        (column, high): (usize, usize),
        (to, between): (&mut Strip, &mut Between),
    ) {
        let bits = self.depth - 8;
        let before = F::REACH / 2;
        let above = before * self.source.stride;
        let to = &mut to.rows[..high];
        let rows = &mut between.rows[..high + F::REACH];
        let [across, down] = self.source.parts;
        match (across, down) {
            (0, 0) => raise(to, self.rows(0, (column, high)), FINE - self.depth),
            (_, 0) => F::along(to, self.rows(before, (column, high)), (across, bits)),
            (0, _) => {
                raise(rows, self.rows(above, (column, high + F::REACH)), 0);
                F::down(to, rows, (down, bits));
            }
            _ => {
                let from = self.rows(above + before, (column, high + F::REACH));
                F::along(rows, from, (across, bits));
                for (woven, two) in between.woven.iter_mut().zip(rows.windows(2)) {
                    *woven = two[0].woven(two[1]);
                }
                F::under(to, &between.woven, down);
            }
        }
    }
}

/// Reads eight samples of each row, `bits` higher than they are.
#[inline(always)]
fn raise(to: &mut [Eight], from: Rows<8>, bits: i32) {
    for (to, from) in to.iter_mut().zip(from) {
        *to = Eight::of(from).raised(bits);
    }
}
