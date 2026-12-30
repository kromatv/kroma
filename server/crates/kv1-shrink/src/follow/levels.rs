use super::Spot;
use crate::coarser::Steps;
use crate::drift::{Coefficients, back, there};
use crate::lanes::Eight;
use crate::levels::{Group, Levels, Shape, Which};

const FARTHEST: i32 = 32000;

/// Coefficients as the film has them, and how many groups of levels they come from.
/// Those that are too large for their room are there without the
/// [whole levels](wholes) in them.
struct Low {
    was: Coefficients,
    count: usize,
    is_far: bool,
}

impl Spot<'_> {
    /// Finds the coarser levels of a block of 8 samples a side or more, and what they
    /// change in how far it drifted.
    #[inline(never)]
    pub(super) fn levels<const STEP: usize>(
        &mut self,
        shape: &Shape,
        steps: &Steps,
        (levels, which): (&mut Levels, Which),
    ) {
        let row = self.side.min(8);
        let mark = levels.mark();
        let low = low((shape, steps), row, (levels, which));
        if low.count == 0 {
            return;
        }
        let place = (&mut *self.plane, self.stride, self.at);
        let mut drift = there::<STEP>((place.0, place.1, place.2), self.side);
        let (mut is, has_any) = settled(&low.was[..row * row], &mut drift, steps);
        back::<STEP>(&drift, place, self.side);
        if low.is_far {
            add_wholes((shape, steps), (&mut is, row), (levels, which));
        }
        if has_any || low.is_far {
            gather(shape, (&is, row), (levels, mark));
        }
    }
}

/// The coefficients of the first `row` rows and columns, as the film has them. The
/// levels beyond them are kept coarser as they are.
#[inline(always)]
fn low((shape, steps): (&Shape, &Steps), row: usize, (levels, which): (&mut Levels, Which)) -> Low {
    let mut low = Low {
        was: [0; 64],
        count: 0,
        is_far: false,
    };
    for nth in 0..which.len() {
        let group = levels.group(which, nth);
        let (column, down) = shape.group(group.number);
        if column >= row / 4 || down >= row / 4 {
            levels.coarsen(group, |level| steps.alone.of(level));
            continue;
        }
        let is_far = &mut low.is_far;
        let was = |level: i16| {
            let coefficient = steps.coefficient(level);
            let wholes = wholes(steps, coefficient);
            *is_far |= wholes != 0;
            (coefficient - wholes * i32::from(steps.is)) as i16
        };
        levels.spread((shape, group), (&mut low.was, row), was);
        low.count += 1;
    }
    low
}

/// How many coarser levels are in a coefficient, but for one it is too large for.
fn wholes(steps: &Steps, coefficient: i32) -> i32 {
    if coefficient.abs() > FARTHEST {
        coefficient / i32::from(steps.is)
    } else {
        0
    }
}

/// Adds to the coarser levels those that were left out of the coefficients.
#[cold]
#[inline(never)]
fn add_wholes(
    (shape, steps): (&Shape, &Steps),
    (is, row): (&mut Coefficients, usize),
    (levels, which): (&Levels, Which),
) {
    let is_low = |group: &&Group| {
        let (column, down) = shape.group(group.number);
        column.max(down) < row / 4
    };
    let mut left_out = [0; 64];
    for group in levels.groups(which).iter().filter(is_low) {
        levels.spread((shape, *group), (&mut left_out, row), |level| {
            wholes(steps, steps.coefficient(level)) as i16
        });
    }
    for (is, left_out) in is.iter_mut().zip(left_out) {
        *is += left_out;
    }
}

/// Keeps the levels of the low frequencies among those kept since `mark`.
fn gather(
    shape: &Shape,
    (block, row): (&Coefficients, usize),
    (levels, mark): (&mut Levels, usize),
) {
    let high = levels.mark();
    let count = if row == 4 { 1 } else { shape.lowest.len() };
    for number in shape.lowest.iter().rev().take(count).rev() {
        let (column, down) = shape.group(*number as u8);
        levels.gather((shape, *number), &block[4 * (down * row + column)..], row);
    }
    if high > mark && levels.mark() > high {
        levels.sort_since(mark);
    }
}

/// The coarser levels that stand nearest to the coefficients of the film once what
/// drifted is taken back, of which `drift` keeps what is left.
#[inline(always)]
fn settled(was: &[i16], drift: &mut Coefficients, steps: &Steps) -> (Coefficients, bool) {
    let [share, up, is] = [steps.share as i16, steps.up, steps.is].map(Eight::all);
    let mut levels = [0; 64];
    let mut any = Eight::all(0);
    for at in (0..was.len()).step_by(8) {
        let was = Eight::at(was, at);
        let wanted = was.minus_held(Eight::at(drift, at));
        let level = wanted
            .size()
            .plus_held(up)
            .times_high(share)
            .on_side_of(wanted);
        any = any.or(level);
        level.put(&mut levels, at);
        level.times(is).minus_held(was).put(drift, at);
    }
    (levels, !any.is_nothing())
}
