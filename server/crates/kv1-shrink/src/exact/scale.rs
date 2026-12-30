use crate::lanes::Eight;

/// How a level becomes a coefficient, as H.265 says it.
#[derive(Clone, Copy, Debug)]
pub(super) struct Scale {
    by: i64,
    without: i32,
}

impl Scale {
    /// For levels `coarseness` coarse of a block of `1 << size` samples of `depth` bits.
    pub(super) fn new(coarseness: i32, depth: i32, size: u32) -> Self {
        const STEPS: [i64; 6] = [40, 45, 51, 57, 64, 72];
        const FLAT: i64 = 16;
        Self {
            by: (STEPS[(coarseness % 6) as usize] * FLAT) << (coarseness / 6),
            without: depth + size as i32 - 5,
        }
    }

    #[inline(always)]
    pub(super) fn of(&self, level: i16) -> i16 {
        let near = (i64::from(level) * self.by + (1 << (self.without - 1))) >> self.without;
        near.clamp(i64::from(i16::MIN), i64::from(i16::MAX)) as i16
    }
}

/// What coefficients that are the samples themselves add to those of `depth` bits.
pub(super) fn plain(coefficients: &[i16], depth: i32, more: &mut [i16]) {
    let without = 20 - depth;
    for (more, coefficient) in more.iter_mut().zip(coefficients) {
        *more = (((i32::from(*coefficient) << 7) + (1 << (without - 1))) >> without) as i16;
    }
}

/// Turns coefficients into levels `step` apart, the higher one of two from `up` of a step
/// under it on. Answers whether any is left.
pub(super) fn quantised(coefficients: &mut [i16], (step, up): (f32, f32)) -> bool {
    let share = Eight::all((65536.0 / step).min(65535.0) as u16 as i16);
    let up = Eight::all((step * up) as i16);
    let mut any = Eight::all(0);
    for at in (0..coefficients.len()).step_by(8) {
        let coefficient = Eight::at(coefficients, at);
        let level = coefficient
            .size()
            .plus_held(up)
            .times_high(share)
            .on_side_of(coefficient);
        any = any.or(level);
        level.put(coefficients, at);
    }
    !any.is_nothing()
}
