use super::shape::Shape;
use super::waves::RISE;
use crate::opus::range::Packed;

const SHORTEST: usize = 15;
/// The furthest back a note goes, with the samples around it.
pub(super) const FURTHEST: usize = 1024 + 2;
/// How long a frame takes to go over to its own note.
const CHANGE: usize = 120;

const WIDTHS: [u8; 3] = [2, 1, 0];
// How much of the sample a period ago, and of those one and two from it.
const WEIGHTS: [[f32; 3]; 3] = [
    [0.306_640_63, 0.217_041_02, 0.129_638_67],
    [0.463_867_2, 0.268_066_4, 0.0],
    [0.799_804_7, 0.100_097_66, 0.0],
];

/// A note that is made stronger once the samples are there.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(super) struct Pitch {
    period: usize,
    gain: f32,
    width: usize,
}

impl Pitch {
    pub(super) fn read(packed: &mut Packed, shape: &Shape) -> Self {
        let has_room = shape.bands.start == 0 && packed.told() + 16 <= packed.bits();
        if !has_room || !packed.bit(1) {
            return Self::default();
        }
        let octave = packed.below(6);
        let period = (16 << octave) + packed.raw(4 + octave) - 1;
        let gain = 0.093_75 * (packed.raw(3) + 1) as f32;
        let width = match packed.told() + 2 <= packed.bits() {
            true => packed.one_of(&WIDTHS, 2),
            false => 0,
        };
        Self {
            period: period as usize,
            gain,
            width,
        }
    }

    fn period(&self) -> usize {
        self.period.max(SHORTEST)
    }

    fn weights(&self) -> [f32; 3] {
        WEIGHTS[self.width].map(|weight| weight * self.gain)
    }

    /// What the samples a period before the one at `at` add to it.
    #[inline(always)]
    fn echo(&self, weights: [f32; 3], (samples, at): (&[f32], usize)) -> f32 {
        let around: &[f32] = &samples[at - self.period() - 2..][..5];
        weights[0] * around[2]
            + weights[1] * (around[1] + around[3])
            + weights[2] * (around[0] + around[4])
    }
}

/// The notes of the last frames, one of which goes over into the next.
#[derive(Clone, Debug, Default)]
pub(super) struct Pitches {
    before: Pitch,
    now: Pitch,
}

impl Pitches {
    /// Makes the notes of a frame of `samples` stronger, from the sample at
    /// `FURTHEST` on. `pitch` is what the frame says, which comes in after its
    /// first samples.
    pub(super) fn strengthen(&self, pitch: Pitch, samples: &mut [f32]) {
        let change = FURTHEST + CHANGE;
        go_over([self.before, self.now], (samples, FURTHEST), change);
        let end = samples.len();
        if end > change {
            go_over([self.now, pitch], (samples, change), end);
        }
    }

    pub(super) fn follow(&mut self, pitch: Pitch, shape: &Shape) {
        self.before = if shape.size > 0 { pitch } else { self.now };
        self.now = pitch;
    }
}

fn go_over([from, to]: [Pitch; 2], (samples, start): (&mut [f32], usize), end: usize) {
    let (old, new) = (from.weights(), to.weights());
    let settled = match from == to {
        true => start,
        false => start + CHANGE,
    };
    if from.gain != 0.0 || to.gain != 0.0 {
        for (at, rise) in (start..settled).zip(&*RISE) {
            let part = rise * rise;
            let before = from.echo(old.map(|weight| weight * (1.0 - part)), (samples, at));
            let after = to.echo(new.map(|weight| weight * part), (samples, at));
            samples[at] += before + after;
        }
    }
    if to.gain != 0.0 {
        for at in settled..end {
            samples[at] += to.echo(new, (samples, at));
        }
    }
}

#[cfg(test)]
mod tests;
