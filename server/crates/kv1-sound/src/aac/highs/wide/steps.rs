use super::tables;
use crate::aac::highs::changes::{Changes, Shared};
use crate::bits::Bits;

/// What a number of a band goes by.
pub(super) struct Steps {
    /// The codes of how it changes from band to band, and of how it changes in time.
    by_band: Shared,
    by_time: Shared,
    least: i32,
    /// What each step is worth, from none on. Those under none are worth as much less.
    worth: &'static [f32],
}

/// How many decibels louder the left is than the right.
pub(super) static COARSE: Steps = Steps {
    by_band: Shared::new(|| Changes::of(&tables::LEVELS)),
    by_time: Shared::new(|| Changes::of(&tables::LEVELS_BY_TIME)),
    least: -7,
    worth: &[0.0, 2.0, 4.0, 7.0, 10.0, 14.0, 18.0, 25.0],
};

/// The same in smaller steps.
pub(super) static FINE: Steps = Steps {
    by_band: Shared::new(|| Changes::of(&tables::FINE)),
    by_time: Shared::new(|| Changes::of(&tables::FINE_BY_TIME)),
    least: -15,
    worth: &[
        0.0, 2.0, 4.0, 6.0, 8.0, 10.0, 13.0, 16.0, 19.0, 22.0, 25.0, 30.0, 35.0, 40.0, 45.0, 50.0,
    ],
};

/// How alike the two are, from the same to the other way round.
pub(super) static UNLIKE: Steps = Steps {
    by_band: Shared::new(|| Changes::of(&tables::UNLIKE)),
    by_time: Shared::new(|| Changes::of(&tables::UNLIKE_BY_TIME)),
    least: 0,
    worth: &[1.0, 0.937, 0.841_18, 0.600_92, 0.367_64, 0.0, -0.589, -1.0],
};

impl Steps {
    /// The steps of `count` bands, each told by what it was, or by the one under it where
    /// there is nothing `before`.
    pub(super) fn read(
        &self,
        bits: &mut Bits<'_>,
        before: Option<&Vec<i32>>,
        count: usize,
    ) -> Vec<i32> {
        if let Some(before) = before {
            let each = before.iter();
            return each.map(|step| step + self.by_time.next(bits)).collect();
        }
        let mut step = 0;
        let each = (0..count).map(|_| {
            step += self.by_band.next(bits);
            step
        });
        each.collect()
    }

    pub(super) fn are_likely(&self, steps: &[i32]) -> bool {
        let likely = self.least..self.worth.len() as i32;
        steps.iter().all(|step| likely.contains(step))
    }

    pub(super) fn worth(&self, step: i32) -> f32 {
        let most = self.worth.len() - 1;
        let worth = self.worth[most.min(step.unsigned_abs() as usize)];
        if step < 0 { -worth } else { worth }
    }
}
