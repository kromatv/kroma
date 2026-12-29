use super::tables::WIDTHS;
use crate::opus::range::Packed;

/// A right angle: all of a band is in its second half.
pub(super) const RIGHT: i32 = 1 << 14;
const LEVEL: i32 = 4;
const LEVEL_OF_TWO: i32 = 16;

/// A band that is cut in two, and what is known of it before.
pub(super) struct Cut {
    pub(super) band: usize,
    /// The lines of each half.
    pub(super) lines: usize,
    pub(super) size: i32,
    pub(super) bits: i32,
    pub(super) kind: Kind,
}

#[derive(Clone, Copy, PartialEq)]
pub(super) enum Kind {
    /// Low lines and high ones.
    Lines,
    /// Early lines and late ones.
    Blocks,
    /// A middle and a side.
    Channels,
    /// The same for both, turned round for one or not.
    Shared,
}

/// How loud each half of a band is beside the other.
pub(super) struct Angle {
    pub(super) angle: i32,
    /// What it took to say it, in eighths of a bit.
    pub(super) spent: i32,
    /// Whether the second channel is the first turned round.
    pub(super) is_turned: bool,
}

impl Angle {
    /// `left` is what the frame has left in all, in eighths of a bit.
    pub(super) fn read(packed: &mut Packed, cut: &Cut, left: i32) -> Self {
        let before = packed.told_eighths();
        let steps = match cut.kind {
            Kind::Shared => 1,
            _ => cut.steps(),
        };
        let (step, is_turned) = match steps {
            1 => (0, cut.may_turn(left) && packed.bit(2)),
            _ => (cut.step(packed, steps), false),
        };
        Self {
            angle: (step * RIGHT as u32 / steps) as i32,
            spent: packed.told_eighths() - before,
            is_turned,
        }
    }

    /// How loud each half is, as a part of 1.
    pub(super) fn gains(&self) -> [f32; 2] {
        self.sides().map(|side| side as f32 / 32_768.0)
    }

    fn sides(&self) -> [i32; 2] {
        match self.angle {
            0 => [32_767, 0],
            RIGHT => [0, 32_767],
            angle => [cosine(angle), cosine(RIGHT - angle)],
        }
    }

    /// How many more eighths of a bit the second of two halves of `lines` lines
    /// takes than the first, all of them at a right angle.
    pub(super) fn balance(&self, lines: usize) -> i32 {
        let [first, second] = self.sides();
        match self.angle {
            0 => -RIGHT,
            RIGHT => RIGHT,
            _ => times((lines as i32 - 1) << 7, ratio(second, first)),
        }
    }
}

impl Cut {
    fn step(&self, packed: &mut Packed, steps: u32) -> u32 {
        match self.kind {
            Kind::Channels if self.lines > 2 => near_middle(packed, steps),
            Kind::Lines => near_even(packed, steps),
            _ => packed.below(steps + 1),
        }
    }

    fn may_turn(&self, left: i32) -> bool {
        let is_channels = matches!(self.kind, Kind::Shared | Kind::Channels);
        is_channels && self.bits > 16 && left > 16
    }
    // Into how many steps a right angle is cut, by the bits there are.
    fn steps(&self) -> u32 {
        const PARTS: [u32; 8] = [
            16_384, 17_866, 19_483, 21_247, 23_170, 25_267, 27_554, 30_048,
        ];
        let is_pair = self.kind == Kind::Channels && self.lines == 2;
        let most = WIDTHS[self.band] + 8 * self.size;
        let level = if is_pair { LEVEL_OF_TWO } else { LEVEL };
        let degrees = 2 * self.lines as i32 - 1 - i32::from(is_pair);
        let bits = (self.bits + degrees * ((most >> 1) - level)) / degrees;
        let bits = bits.min(self.bits - most - 32).min(64);
        match bits {
            ..4 => 1,
            _ => ((PARTS[(bits & 7) as usize] >> (14 - (bits >> 3))) + 1) >> 1 << 1,
        }
    }
}

// A step up to the middle is three times as likely as one after it.
fn near_middle(packed: &mut Packed, steps: u32) -> u32 {
    let middle = steps / 2;
    let first = 3 * (middle + 1);
    let total = first + middle;
    let place = packed.place(total);
    if place < first {
        let step = place / 3;
        packed.settle(3 * step, 3 * step + 3, total);
        step
    } else {
        packed.settle(place, place + 1, total);
        place - first + middle + 1
    }
}

// A step is the more likely the nearer it is to the middle.
fn near_even(packed: &mut Packed, steps: u32) -> u32 {
    let half = steps / 2 + 1;
    let total = half * half;
    let place = packed.place(total);
    let (step, before, wide) = if place < half * (half - 1) / 2 {
        let step = ((8 * place + 1).isqrt() - 1) / 2;
        (step, step * (step + 1) / 2, step + 1)
    } else {
        let step = (2 * (steps + 1) - (8 * (total - place - 1) + 1).isqrt()) / 2;
        let wide = steps + 1 - step;
        (step, total - wide * (wide + 1) / 2, wide)
    };
    packed.settle(before, before + wide, total);
    step
}

// The product of two 16-bit numbers, as a part of 1.
fn times(one: i32, other: i32) -> i32 {
    (i32::from(one as i16) * i32::from(other as i16) + 16_384) >> 15
}

// The encoder must find the very same number, so this is no job for a float.
fn cosine(angle: i32) -> i32 {
    let square = (4096 + angle * angle) >> 13;
    let bend = times(square, 8277 + times(-626, square));
    1 + 32_767 - square + times(square, bend - 7651)
}

// The logarithm of one side beside the other.
fn ratio(one: i32, other: i32) -> i32 {
    let log = |side: i32| 32 - side.leading_zeros() as i32;
    let bent = |side: i32| {
        let side = side << (15 - log(side));
        times(side, times(side, -2597) + 7932)
    };
    ((log(one) - log(other)) << 11) + bent(one) - bent(other)
}

#[cfg(test)]
mod tests;
