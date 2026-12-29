use super::fixed::{part, rounded, sample};
use super::tables::{HAS_NO_SIDE, ONE_OF_3, ONE_OF_5, SIDE_PAIRS, SIDES};
use crate::opus::range::Packed;

/// How long a frame takes to go over to its own shares, in ms.
const CHANGE: usize = 8;

/// How much of the middle is in the side: of its low sounds and of all of them,
/// in 8192ths.
pub(super) type Shares = [i32; 2];

pub(super) fn read_shares(packed: &mut Packed) -> Shares {
    const STEP: i32 = 6554;
    let pair = packed.one_of(&SIDE_PAIRS, 8);
    let steps = [pair / 5, pair % 5].map(|high| {
        let at = packed.one_of(&ONE_OF_3, 8) + 3 * high;
        (at, packed.one_of(&ONE_OF_5, 8) as i32)
    });
    let [low, all] = steps.map(|(at, within)| {
        let step = part(SIDES[at + 1] - SIDES[at], STEP);
        SIDES[at] + step * (2 * within + 1)
    });
    [low - all, all]
}

pub(super) fn has_no_side(packed: &mut Packed) -> bool {
    packed.one_of(&HAS_NO_SIDE, 8) == 1
}

/// The end of the last frame, which the next one starts with.
#[derive(Default)]
pub(super) struct Sides {
    shares: Shares,
    middle: [i32; 2],
    side: [i32; 2],
}

impl Sides {
    /// Forgets the side, for a stream that had none.
    pub(super) fn forget(&mut self) {
        self.shares = [0; 2];
        self.side = [0; 2];
    }

    /// The samples of a frame without a side, one later than they were made.
    pub(super) fn middle(&mut self, middle: &[i32]) -> Vec<i32> {
        let mut middle = after(&mut self.middle, middle);
        middle.pop();
        middle.remove(0);
        middle
    }

    /// The left and the right of a frame at `rate` kHz, also one sample later.
    pub(super) fn part(
        &mut self,
        (shares, rate): (Shares, usize),
        [middle, side]: [&[i32]; 2],
    ) -> [Vec<i32>; 2] {
        let middle = after(&mut self.middle, middle);
        let side = after(&mut self.side, side);
        let change = (CHANGE * rate) as i32;
        let steps: Shares = std::array::from_fn(|at| {
            rounded((shares[at] - self.shares[at]) * (65_536 / change), 16)
        });
        let mut now = std::mem::replace(&mut self.shares, shares);
        let mut both = [Vec::new(), Vec::new()];
        for (at, (around, side)) in middle.windows(3).zip(&side[1..]).enumerate() {
            now = match at < change as usize {
                true => [now[0] + steps[0], now[1] + steps[1]],
                false => shares,
            };
            let low = (around[0] + around[2] + (around[1] << 1)) << 9;
            let side = (side << 8) + part(low, now[0]) + part(around[1] << 11, now[1]);
            let side = sample(rounded(side, 8));
            both[0].push(sample(around[1] + side));
            both[1].push(sample(around[1] - side));
        }
        both
    }
}

// The samples after the last two of before, which become the last two of them.
fn after(before: &mut [i32; 2], samples: &[i32]) -> Vec<i32> {
    let all = [before, samples].concat();
    before.copy_from_slice(&all[all.len() - 2..]);
    all
}

#[cfg(test)]
mod tests;
