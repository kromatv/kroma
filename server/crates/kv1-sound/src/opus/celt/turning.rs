use std::f32::consts::{FRAC_1_SQRT_2, FRAC_PI_2};

use crate::opus::range::Packed;

/// The most lines a band has.
pub(super) const WIDEST: usize = 176;

// Where each part of a band whose blocks were mixed goes, for 2, 4, 8 and 16.
const ORDERS: [&[usize]; 4] = [
    &[1, 0],
    &[3, 0, 2, 1],
    &[7, 0, 4, 3, 6, 1, 5, 2],
    &[15, 0, 8, 7, 12, 3, 11, 4, 14, 1, 9, 6, 13, 2, 10, 5],
];

/// How the lines of a band are held: those of every block side by side, or
/// block after block.
#[derive(Clone, Copy)]
pub(super) struct Blocks {
    pub(super) count: usize,
    /// Whether they come of one long block.
    pub(super) are_mixed: bool,
}

impl Blocks {
    fn place(self, block: usize) -> usize {
        match self.are_mixed {
            true => ORDERS[self.count.ilog2() as usize - 1][block],
            false => block,
        }
    }

    /// Puts the lines of a block after those of the one before.
    pub(super) fn part(self, lines: &mut [f32]) {
        let mut parted = [0.0; WIDEST];
        let each = lines.len() / self.count;
        for block in 0..self.count {
            let to = &mut parted[self.place(block) * each..][..each];
            let from = lines[block..].iter().step_by(self.count);
            to.iter_mut().zip(from).for_each(|(to, from)| *to = *from);
        }
        lines.copy_from_slice(&parted[..lines.len()]);
    }

    /// Undoes `part`.
    pub(super) fn join(self, lines: &mut [f32]) {
        let mut joined = [0.0; WIDEST];
        let each = lines.len() / self.count;
        for block in 0..self.count {
            let from = &lines[self.place(block) * each..][..each];
            let to = joined[block..].iter_mut().step_by(self.count);
            to.zip(from).for_each(|(to, from)| *to = *from);
        }
        lines.copy_from_slice(&joined[..lines.len()]);
    }
}

/// Turns each two lines that are `stride` apart into their sum and difference.
/// `stride` is a power of two and twice of it goes into the lines.
#[inline]
pub(super) fn pair(lines: &mut [f32], stride: usize) {
    for both in lines.chunks_exact_mut(2 * stride) {
        let (first, second) = both.split_at_mut(stride);
        for (one, other) in first.iter_mut().zip(second) {
            let (sum, apart) = (*one + *other, *one - *other);
            (*one, *other) = (FRAC_1_SQRT_2 * sum, FRAC_1_SQRT_2 * apart);
        }
    }
}

/// How far the pulses of a band are spread over the lines around them.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Spread {
    None,
    Light,
    Normal,
    Aggressive,
}

impl Spread {
    pub(super) fn read(packed: &mut Packed) -> Self {
        const LIKELY: [u8; 4] = [25, 23, 2, 0];
        const ALL: [Spread; 4] = [
            Spread::None,
            Spread::Light,
            Spread::Normal,
            Spread::Aggressive,
        ];
        if packed.told() + 4 > packed.bits() {
            return Self::Normal;
        }
        ALL[packed.one_of(&LIKELY, 5)]
    }

    fn factor(self) -> Option<usize> {
        match self {
            Self::None => None,
            Self::Light => Some(15),
            Self::Normal => Some(10),
            Self::Aggressive => Some(5),
        }
    }

    /// Spreads the `pulses` pulses of each of `blocks` blocks in `lines`.
    pub(super) fn turn(self, lines: &mut [f32], (blocks, pulses): (usize, usize)) {
        let count = lines.len();
        let Some(factor) = self.factor().filter(|_| 2 * pulses < count) else {
            return;
        };
        let gain = count as f32 / (count + factor * pulses) as f32;
        let (sin, cos) = (FRAC_PI_2 * 0.5 * gain * gain).sin_cos();
        let far = match count >= 8 * blocks {
            true => (1..)
                .find(|far| (far * far + far) * blocks + (blocks >> 2) >= count)
                .unwrap_or(1),
            false => 0,
        };
        for block in lines.chunks_exact_mut(count / blocks) {
            if far > 0 {
                turn(block, far, [sin, cos]);
            }
            turn(block, 1, [cos, sin]);
        }
    }
}

// Turns each line and the one `stride` after it by an angle, there and back.
fn turn(lines: &mut [f32], stride: usize, [cos, sin]: [f32; 2]) {
    let last = lines.len() - stride;
    let mut both = |at: usize| {
        let (one, other) = (lines[at], lines[at + stride]);
        lines[at + stride] = cos * other + sin * one;
        lines[at] = cos * one - sin * other;
    };
    (0..last).for_each(&mut both);
    (0..last.saturating_sub(stride)).rev().for_each(&mut both);
}
