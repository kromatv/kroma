//! How levels become coarser ones.

/// How much coarser the levels of a film become where that is possible: each six double
/// the step from one to the next.
pub(crate) const MORE: i32 = 10;
/// How much coarser those of the chroma become, where they do. A loss in the colors is seen
/// first.
pub(crate) const MORE_CHROMA: i32 = 5;
/// How coarse levels are at most.
pub(crate) const COARSEST: i32 = 51;

/// Up to which part of a step a level is made the lower one of two, in blocks drawn
/// from their own picture and in the others.
pub(crate) const UP_ALONE: f32 = 0.4;
pub(crate) const UP: f32 = 0.33;

/// How much further than that the levels of a run of pictures go, which are `coarseness`
/// coarse as a rule, for them to become about as coarse as those of any other film. That is
/// a little finer in pictures less `wide` than a phone, which shows them enlarged.
pub(crate) fn further(coarseness: i32, wide: i32) -> i32 {
    const WIDE: i32 = 1280;
    const FARTHEST: i32 = 8;
    let aim = if wide < WIDE { 37 } else { 40 };
    (aim - MORE - coarseness).clamp(0, FARTHEST)
}

/// How coarse levels are once they are `more` coarser, if there are any as coarse.
#[inline(always)]
pub(crate) fn coarser(coarseness: i8, more: i32) -> i8 {
    (i32::from(coarseness) + more).min(COARSEST) as i8
}

/// How much finer or coarser than told the levels of the chroma may be at most.
pub(crate) const MOST_SHIFT: i32 = 12;

/// How much coarser the levels of the chroma are to be told to be than those of the luma,
/// which are `more` coarser, where they were told to be `shift` coarser.
pub(crate) fn shift_for(shift: i32, [more, more_chroma]: [i32; 2]) -> i32 {
    shift - more + more_chroma
}

/// How much coarser the levels of the luma can become where those of the chroma, which are
/// `shifts` coarser than told, become `more_chroma` coarser. `None` where that is not worth it.
pub(crate) fn more_for(shifts: [i32; 2], more_chroma: i32) -> Option<i32> {
    const LEAST: i32 = 6;
    let room = shifts.map(|shift| shift + more_chroma + MOST_SHIFT);
    let more = MORE.min(room[0]).min(room[1]);
    (more >= LEAST).then_some(more)
}

/// How coarse levels are whose step is one.
pub(crate) const EVEN: i32 = 4;

/// The step from one level to the next.
pub(crate) fn step(coarseness: i32) -> f32 {
    const STEPS: [f32; 6] = [40.0, 45.0, 51.0, 57.0, 64.0, 72.0];
    let doubled = 1 << coarseness.div_euclid(6).clamp(0, 15);
    STEPS[coarseness.rem_euclid(6) as usize] * doubled as f32 / 64.0
}

/// How coarse the levels of the chroma are where those of the luma are `coarseness`
/// and `shift` is added.
pub(crate) fn of_chroma(coarseness: i32, shift: i32, depth: i32) -> i32 {
    const BETWEEN: [i32; 13] = [29, 30, 31, 32, 33, 33, 34, 34, 35, 35, 36, 36, 37];
    let coarseness = (coarseness + shift).clamp(-below(depth), 57);
    match coarseness {
        ..30 => coarseness,
        30..43 => BETWEEN[coarseness as usize - 30],
        _ => coarseness - 6,
    }
}

/// How far below nothing the coarseness of samples of `depth` bits goes.
pub(crate) fn below(depth: i32) -> i32 {
    6 * (depth - 8)
}

/// How a level becomes one of another step where nothing is known of what it is added
/// to.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Step {
    share: u32,
    up: u32,
    least: u16,
}

/// The steps of the planes of each block, by its coarseness.
pub(crate) struct Coarser {
    steps: Vec<[Step; 3]>,
    below: i32,
}

impl Step {
    /// From levels that are `was` apart to those that are `is`.
    pub(crate) fn new([was, is]: [f32; 2]) -> Self {
        let [share, up] = [was / is, UP].map(|part| (part * 65536.0) as u32);
        Self {
            share,
            up,
            least: (65536 - up).div_ceil(share).min(32768) as u16,
        }
    }

    #[inline(always)]
    pub(crate) fn of(&self, level: i16) -> i16 {
        let size = level.unsigned_abs();
        if size < self.least {
            return 0;
        }
        let size = (u64::from(size) * u64::from(self.share) + u64::from(self.up)) >> 16;
        let size = size.min(i16::MAX as u64) as i16;
        if level < 0 { -size } else { size }
    }
}

impl Coarser {
    /// For levels of the luma and of the chroma that become `more` coarser, in slices where
    /// those of the chroma are `shifts` coarser than told.
    pub(crate) fn new(depth: i32, shifts: [i32; 2], more: [i32; 2]) -> Self {
        let below = below(depth);
        let steps = |coarseness: i32| {
            let both = [coarseness, (coarseness + more[0]).min(COARSEST)];
            let chroma = |shift: i32| {
                let shifts = [shift, shift_for(shift, more)];
                [0, 1].map(|nth| of_chroma(both[nth], shifts[nth], depth))
            };
            [both, chroma(shifts[0]), chroma(shifts[1])]
                .map(|both| Step::new(both.map(|both| step(both + below))))
        };
        Self {
            steps: (-below..=COARSEST).map(steps).collect(),
            below,
        }
    }

    #[inline(always)]
    pub(crate) fn of(&self, coarseness: i8) -> &[Step; 3] {
        &self.steps[(i32::from(coarseness) + self.below) as usize]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn six_more_double_the_step() {
        assert_eq!([4, 10, 16, 22].map(step), [1.0, 2.0, 4.0, 8.0]);
    }

    #[test]
    fn levels_do_not_become_coarser_than_there_are() {
        assert_eq!(
            [-12, 0, 41, 45, 51].map(|coarseness| coarser(coarseness, MORE)),
            [-2, 10, 51, 51, 51]
        );
    }

    #[test]
    fn the_levels_of_a_run_go_further_the_finer_they_are() {
        let of = |wide: i32| [12, 22, 24, 28, 30, 36].map(|coarseness| further(coarseness, wide));

        assert_eq!(of(1920), [8, 8, 6, 2, 0, 0]);
        assert_eq!(of(720), [8, 5, 3, 0, 0, 0]);
    }

    #[test]
    fn the_chroma_is_finer_than_the_luma_where_that_is_coarse() {
        let of = |coarseness: i32| of_chroma(coarseness, 0, 8);

        assert_eq!(
            [-4, 0, 29, 30, 35, 42, 43, 51].map(of),
            [0, 0, 29, 29, 33, 37, 37, 45]
        );
        assert_eq!(of_chroma(50, 12, 8), 51);
        assert_eq!(of_chroma(-10, -6, 10), -12);
    }

    #[test]
    fn a_level_becomes_the_nearest_or_the_one_below() {
        let coarser = Coarser::new(10, [0, 0], [MORE, 0]);
        let [luma, ..] = coarser.of(20);

        assert_eq!(
            [0, 2, 3, -3, 5, 6, -32].map(|level| luma.of(level)),
            [0, 0, 1, -1, 1, 2, -10]
        );
    }
}
