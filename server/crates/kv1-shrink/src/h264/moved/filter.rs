use super::held;
use crate::lanes::Eight;
use crate::moved::{From, Rect, Source};
use crate::plane::Plane;

/// The most rows a part has.
pub(super) const HIGHEST: usize = 16;
/// How many steps there are from one sample to the next, as an exponent.
const STEPS: u32 = 2;
/// How many rows a filter reaches before the first, and before and after them all.
const BEFORE: usize = 2;
const REACH: usize = 5;

/// Eight columns that were filtered along themselves, and not rounded.
pub(super) struct Between([Eight; HIGHEST + REACH]);

impl Default for Between {
    fn default() -> Self {
        Self([Eight::all(0); HIGHEST + REACH])
    }
}

/// Eight columns of a part, and where they come from.
#[derive(Clone, Copy)]
pub(super) struct Way<'a>(Source<'a>);

/// The sum of six samples in a row, by how far they are from the middle, 32 times as
/// large as a sample.
#[inline(always)]
fn sum(six: impl Fn(usize) -> Eight) -> Eight {
    let near = six(2).plus(six(3));
    let next = six(1).plus(six(4));
    let far = six(0).plus(six(5));
    let four = near.raised(2).minus(next);
    four.raised(2).plus(four).plus(far)
}

#[inline(always)]
fn rounded(sum: Eight) -> Eight {
    held(sum.plus(Eight::all(16)).lowered(5))
}

/// The sum of six sums, as a sample. It does not fit sixteen bits: its lowest four are
/// dropped on the way, which gives the same sample.
#[inline(always)]
fn twice(six: impl Fn(usize) -> Eight) -> Eight {
    let near = six(2).plus(six(3));
    let next = six(1).plus(six(4));
    let far = six(0).plus(six(5));
    let less = far.minus(next).lowered(2).minus(next).plus(near);
    held(less.lowered(2).plus(near).plus(Eight::all(32)).lowered(6))
}

impl<'a> Way<'a> {
    #[inline(always)]
    pub(super) fn new(from: &From<'a>, part: Rect) -> Self {
        Self(Source::new(from, part, STEPS))
    }

    /// The same for another plane as large as the first.
    #[inline(always)]
    pub(super) fn of(self, plane: &'a Plane) -> Self {
        Self(self.0.of(plane))
    }

    /// Finds the rows of the eight columns from `column` on.
    pub(super) fn strip(&self, column: usize, to: &mut [Eight], between: &mut Between) {
        let at = self.0.begins + column;
        let [across, down] = self.0.parts;
        // The nearest whole column and row.
        let aside = at + across / 3;
        let below = at + down / 3 * self.0.stride;
        match (across, down) {
            (_, 0) | (0, _) => self.straight(at, to),
            (2, _) | (_, 2) => {
                self.both(at, to, between);
                if down != 2 {
                    self.mix(to, |to| self.along(below, to));
                } else if across != 2 {
                    self.mix(to, |to| self.down(aside, to));
                }
            }
            _ => {
                self.along(below, to);
                self.mix(to, |to| self.down(aside, to));
            }
        }
    }

    /// The same of a part that lies between two columns or two rows at most, not both.
    #[inline(always)]
    fn straight(&self, at: usize, to: &mut [Eight]) {
        let [across, down] = self.0.parts;
        if across > 0 {
            self.along(at, to);
        } else if down > 0 {
            self.down(at, to);
        } else {
            return self.whole(at, to);
        }
        if across + down != 2 {
            self.halfway(at + across / 3 + down / 3 * self.0.stride, to);
        }
    }

    #[inline(always)]
    fn whole(&self, at: usize, to: &mut [Eight]) {
        self.each(at, to, |_, row| row);
    }

    /// Goes half the way to the whole samples from `at` on.
    #[inline(always)]
    fn halfway(&self, at: usize, to: &mut [Eight]) {
        self.each(at, to, Eight::middle);
    }

    /// Makes of each row and of the whole samples from `at` on another.
    #[inline(always)]
    fn each(&self, at: usize, to: &mut [Eight], make: impl Fn(Eight, Eight) -> Eight) {
        let rows = self.0.rows::<8>(at, to.len());
        for (to, row) in to.iter_mut().zip(rows) {
            *to = make(*to, Eight::of(row));
        }
    }

    #[inline(always)]
    fn mix(&self, to: &mut [Eight], find: impl Fn(&mut [Eight])) {
        let mut other = [Eight::all(0); HIGHEST];
        let other = &mut other[..to.len()];
        find(other);
        for (to, other) in to.iter_mut().zip(other) {
            *to = to.middle(*other);
        }
    }

    #[inline(always)]
    fn along(&self, at: usize, to: &mut [Eight]) {
        let rows = self.0.rows::<16>(at - BEFORE, to.len());
        for (to, row) in to.iter_mut().zip(rows) {
            *to = rounded(sum(|nth| Eight::at(row, nth)));
        }
    }

    #[inline(always)]
    fn down(&self, at: usize, to: &mut [Eight]) {
        let mut all = [Eight::all(0); HIGHEST + REACH];
        let all = &mut all[..to.len() + REACH];
        self.whole(at - BEFORE * self.0.stride, all);
        for (to, rows) in to.iter_mut().zip(all.windows(REACH + 1)) {
            *to = rounded(sum(|nth| rows[nth]));
        }
    }

    #[inline(always)]
    fn both(&self, at: usize, to: &mut [Eight], Between(all): &mut Between) {
        let all = &mut all[..to.len() + REACH];
        let rows = self
            .0
            .rows::<16>(at - BEFORE * self.0.stride - BEFORE, all.len());
        for (sums, row) in all.iter_mut().zip(rows) {
            *sums = sum(|nth| Eight::at(row, nth));
        }
        for (to, rows) in to.iter_mut().zip(all.windows(REACH + 1)) {
            *to = twice(|nth| rows[nth]);
        }
    }
}
