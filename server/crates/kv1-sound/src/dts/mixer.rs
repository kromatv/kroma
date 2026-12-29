use std::f32::consts::FRAC_1_SQRT_2;

use super::bank::Bank;
use super::frame::Frame;
use super::samples::{LONGEST, Mixed, Samples};
use super::{BANDS, CHANNELS};

type Gains = [[f32; CHANNELS]; 2];

/// Turns the bands of all channels into two. They are mixed before they are put
/// together, so that five channels cost no more than two.
pub(super) struct Mixer {
    banks: [Bank; 2],
}

impl Mixer {
    pub(super) fn new() -> Self {
        Self {
            banks: [Bank::new(), Bank::new()],
        }
    }

    /// Adds `slots` of silence to `sound`.
    pub(super) fn silence(&mut self, slots: usize, sound: &mut Vec<f32>) {
        sound.resize(sound.len() + slots * 2 * BANDS, 0.0);
        self.banks.iter_mut().for_each(Bank::silence);
    }

    /// Adds the first `slots` of `samples` to `sound`, a left and a right sample
    /// after another.
    pub(super) fn mix(
        &mut self,
        (frame, samples): (&Frame, &Samples),
        slots: usize,
        sound: &mut Vec<f32>,
    ) {
        let [left, right] = gains(frame).map(|gains| side(samples, &gains));
        let [first, second] = &mut self.banks;
        for (left, right) in left.iter().zip(&right).take(slots) {
            let left = first.put_together(left, frame.is_exact);
            let right = second.put_together(right, frame.is_exact);
            sound.extend(
                left.iter()
                    .zip(&right)
                    .flat_map(|(left, right)| [*left, *right]),
            );
        }
    }
}

// The bands of one side, slot by slot.
#[inline(always)]
fn side(samples: &Samples, gains: &[f32; CHANNELS]) -> [[f32; BANDS]; LONGEST] {
    let mut side = [[0f32; BANDS]; LONGEST];
    for band in 0..BANDS {
        let mut mixed: Mixed = [0.0; LONGEST];
        for (channel, gain) in gains.iter().enumerate().filter(|(_, gain)| **gain != 0.0) {
            samples.add((channel, band), *gain, &mut mixed);
        }
        for (slot, mixed) in side.iter_mut().zip(mixed) {
            slot[band] = mixed;
        }
    }
    side
}

// How loud each channel goes into the left and the right, by layout.
fn gains(frame: &Frame) -> Gains {
    const SUM_AND_DIFFERENCE: usize = 3;
    let mut gains = [[0.0; CHANNELS]; 2];
    let [front, back] = frame.is_joined;
    let has_center = matches!(frame.layout, 0 | 5 | 7 | 9);
    if has_center {
        gains.iter_mut().for_each(|side| side[0] = FRAC_1_SQRT_2);
    }
    let first = usize::from(has_center);
    if frame.layout > 0 {
        let is_joined = front || frame.layout == SUM_AND_DIFFERENCE;
        pair(&mut gains, first, (1.0, is_joined));
    }
    let behind = first + 2;
    match frame.layout {
        6 | 7 => gains.iter_mut().for_each(|side| side[behind] = 0.5),
        8 | 9 => pair(&mut gains, behind, (FRAC_1_SQRT_2, back)),
        _ => {}
    }
    gains
}

// A left channel and the right one after it, or what they have in common and
// what they do not.
fn pair(gains: &mut Gains, left: usize, (gain, is_joined): (f32, bool)) {
    let right = left + 1;
    gains[0][left] = gain;
    gains[1][right] = if is_joined { -gain } else { gain };
    if is_joined {
        gains[0][right] = gain;
        gains[1][left] = gain;
    }
}

#[cfg(test)]
mod tests;
