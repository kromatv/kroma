use super::BANDS;
use super::tables::{EXACT, USUAL};
use crate::transform::Cosine;

/// How many slots the filter reaches over.
const REACH: usize = 16;

type Slot = [f32; BANDS];

/// Puts the bands of one side together again, 32 samples for each slot.
pub(super) struct Bank {
    cosine: Cosine,
    filters: [[Slot; REACH]; 2],
    past: [[Slot; 2]; REACH],
    at: usize,
}

impl Bank {
    pub(super) fn new() -> Self {
        Self {
            cosine: Cosine::new(BANDS),
            filters: [filter(&USUAL), filter(&EXACT)],
            past: [[[0.0; BANDS]; 2]; REACH],
            at: 0,
        }
    }

    pub(super) fn silence(&mut self) {
        self.past = [[[0.0; BANDS]; 2]; REACH];
    }

    /// The samples of a slot, out of one of each of its bands.
    #[inline(always)]
    pub(super) fn put_together(&mut self, bands: &Slot, is_exact: bool) -> Slot {
        let mut turned = [0f32; BANDS];
        self.cosine.turn(bands, &mut turned);
        self.at = (self.at + 1) % REACH;
        let mut mirrored = turned;
        mirrored.reverse();
        let [unlike, alike] = &mut self.past[self.at];
        for band in 0..BANDS {
            unlike[band] = turned[band] - mirrored[band];
            alike[band] = -turned[band] - mirrored[band];
        }
        let mut sound = [0f32; BANDS];
        for (back, filter) in self.filters[usize::from(is_exact)].iter().enumerate() {
            let past = &self.past[(self.at + REACH - back) % REACH][back % 2];
            for band in 0..BANDS {
                sound[band] += filter[band] * past[band];
            }
        }
        sound
    }
}

// The whole filter, as loud as 16 bits can be where the bands are as loud as 24
// can.
fn filter(half: &[f32; 256]) -> [Slot; REACH] {
    const LOUDNESS: f32 = std::f32::consts::SQRT_2 / 16.0;
    std::array::from_fn(|slot| {
        std::array::from_fn(|band| {
            let at = slot * BANDS + band;
            let value = half
                .get(at)
                .copied()
                .unwrap_or_else(|| -half[2 * half.len() - 1 - at]);
            value * LOUDNESS
        })
    })
}

#[cfg(test)]
mod tests;
