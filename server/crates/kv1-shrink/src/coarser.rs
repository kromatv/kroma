//! How levels become coarser ones.

use crate::sets::OfFilm;

/// How much coarser the levels of a film become: each six double the step from one to
/// the next.
const MORE: i32 = 10;
/// How coarse levels are at most.
pub(crate) const COARSEST: i32 = 51;

/// Up to which part of a step a level is made the lower one of two, in blocks drawn
/// from their own picture and in the others.
pub(crate) const UP_ALONE: f32 = 0.4;
const UP: f32 = 0.33;

/// How coarse levels of the given coarseness are to become.
#[inline(always)]
pub(crate) fn coarser(coarseness: i32) -> i32 {
    (coarseness + MORE).min(COARSEST)
}

/// The step from one level to the next.
pub(crate) fn step(coarseness: i32) -> f32 {
    const STEPS: [f32; 6] = [40.0, 45.0, 51.0, 57.0, 64.0, 72.0];
    STEPS[coarseness.rem_euclid(6) as usize] * 2f32.powi(coarseness.div_euclid(6)) / 64.0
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

/// How a level becomes a coarser one where nothing is known of what it is added to.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Alone {
    share: u32,
    up: u32,
    least: u16,
}

/// The steps of a plane before and after, four times as large as they are, and what
/// brings a coefficient to a level.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Steps {
    pub(crate) was: i32,
    pub(crate) is: i16,
    pub(crate) share: u16,
    pub(crate) up: i16,
    pub(crate) alone: Alone,
}

/// The steps of the planes of each block, by its coarseness.
pub(crate) struct Coarser {
    in_others: Vec<[Steps; 3]>,
    in_alone: Vec<[Steps; 3]>,
    below: i32,
}

impl Alone {
    fn new([was, is]: [f32; 2], up: f32) -> Self {
        let [share, up] = [was / is, up].map(|part| (part * 65536.0) as u32);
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
        let size = ((u32::from(size) * self.share + self.up) >> 16) as i16;
        if level < 0 { -size } else { size }
    }
}

impl Steps {
    fn new([was, is]: [f32; 2], up: f32) -> Self {
        let four = (is * 4.0).round().max(2.0);
        Self {
            was: (was * 1024.0) as i32,
            is: four as i16,
            share: (65536.0 / four) as u16,
            up: (four * up) as i16,
            alone: Alone::new([was, is], up),
        }
    }

    /// The coefficient a level stood for.
    #[inline(always)]
    pub(crate) fn coefficient(&self, level: i16) -> i32 {
        (i32::from(level) * self.was + 128) >> 8
    }

    /// The coarser level nearest to a coefficient.
    #[inline(always)]
    pub(crate) fn level(&self, coefficient: i32) -> i16 {
        let size = (coefficient.unsigned_abs() + self.up as u32) * u32::from(self.share);
        let size = (size >> 16) as i16;
        if coefficient < 0 { -size } else { size }
    }
}

impl Coarser {
    /// For slices whose levels of the chroma are `shifts` coarser than told.
    pub(crate) fn new(film: &OfFilm, shifts: [i32; 2]) -> Self {
        let below = below(film.depth);
        let steps = |coarseness: i32, up: f32| {
            let both = [coarseness, coarser(coarseness)];
            let chroma = |shift: i32| both.map(|both| of_chroma(both, shift, film.depth));
            [both, chroma(shifts[0]), chroma(shifts[1])]
                .map(|both| Steps::new(both.map(|both| step(both + below)), up))
        };
        let all = |up: f32| {
            (-below..=COARSEST)
                .map(|coarseness| steps(coarseness, up))
                .collect()
        };
        Self {
            in_others: all(UP),
            in_alone: all(UP_ALONE),
            below,
        }
    }

    #[inline(always)]
    pub(crate) fn of(&self, is_alone: bool, coarseness: i8) -> &[Steps; 3] {
        let steps = if is_alone {
            &self.in_alone
        } else {
            &self.in_others
        };
        &steps[(i32::from(coarseness) + self.below) as usize]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn film() -> OfFilm {
        OfFilm {
            depth: 10,
            ..OfFilm::default()
        }
    }

    #[test]
    fn six_more_double_the_step() {
        assert_eq!([4, 10, 16, 22].map(step), [1.0, 2.0, 4.0, 8.0]);
    }

    #[test]
    fn levels_do_not_become_coarser_than_there_are() {
        assert_eq!([-12, 0, 41, 45, 51].map(coarser), [-2, 10, 51, 51, 51]);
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
    fn a_level_on_its_own_becomes_the_nearest_or_the_one_below() {
        let coarser = Coarser::new(&film(), [0, 0]);
        let [luma, ..] = coarser.of(false, 20);
        let [alone, ..] = coarser.of(true, 20);

        assert_eq!(
            [0, 2, 3, -3, 5, 6, -32].map(|level| luma.alone.of(level)),
            [0, 0, 1, -1, 1, 2, -10]
        );
        assert_eq!(
            [1, 2, -2, 32].map(|level| alone.alone.of(level)),
            [0, 1, -1, 10]
        );
    }

    #[test]
    fn a_level_and_the_coefficient_it_stands_for_go_together() {
        let coarser = Coarser::new(&film(), [0, 0]);
        let [luma, ..] = coarser.of(false, 20);

        let coefficient = luma.coefficient(9);

        assert_eq!(coefficient, 9 * 102);
        assert_eq!(luma.level(coefficient), 3);
        assert_eq!(luma.level(-coefficient), -3);
        assert_eq!(luma.level(100), 0);
    }
}
