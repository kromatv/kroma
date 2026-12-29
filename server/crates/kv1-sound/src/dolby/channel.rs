use std::ops::Range;

use super::allocation::{Allocation, Redo};
use crate::bits::Bits;

/// How many channels a frame may have.
pub(super) const COUNT: usize = 7;
/// The one whose lines several others share.
pub(super) const SHARED: usize = 0;
pub(super) const BASS: usize = 6;
/// How many lines a block has.
pub(super) const LINES: usize = 256;

/// One channel, as it lasts from one block to the next.
pub(super) struct Channel {
    /// The lines that are coded in it.
    pub(super) span: Range<usize>,
    /// How many times each line is halved.
    pub(super) exponents: [u8; LINES],
    pub(super) allocation: Allocation,
    /// The six blocks of each line, where they are coded together.
    pub(super) together: [[i32; 6]; LINES],
    pub(super) lines: [f32; LINES],
}

impl Default for Channel {
    fn default() -> Self {
        Self {
            span: 0..0,
            exponents: [0; LINES],
            allocation: Allocation::default(),
            together: [[0; 6]; LINES],
            lines: [0.0; LINES],
        }
    }
}

impl Channel {
    /// Reads how loud its lines are, each number standing for one, two or four
    /// of them as `strategy` says, and nothing where that is 0.
    pub(super) fn read_exponents(&mut self, bits: &mut Bits<'_>, (at, strategy): (usize, u8)) {
        if strategy == 0 {
            return;
        }
        self.allocation.redo(Redo::All);
        let each = 1 << (strategy - 1);
        let lines = self.span.len();
        let groups = match at {
            SHARED => lines / (3 * each),
            BASS => 2,
            _ => (lines + 3 * each - 4) / (3 * each),
        };
        let first = bits.take(4) as i32;
        let (exponent, from) = if at == SHARED {
            (first << 1, 0)
        } else {
            (first, 1)
        };
        if at != SHARED {
            self.exponents[0] = first as u8;
        }
        self.follow(bits, (exponent, self.span.start + from), (groups, each));
        if !matches!(at, SHARED | BASS) {
            bits.skip(2);
        }
    }

    // Three changes in each number, from one exponent to the next.
    fn follow(
        &mut self,
        bits: &mut Bits<'_>,
        (mut exponent, mut line): (i32, usize),
        (groups, each): (usize, usize),
    ) {
        for _ in 0..groups {
            let three = bits.take(7) as i32;
            for change in [three / 25, three / 5 % 5, three % 5] {
                exponent = (exponent + change - 2).clamp(0, 24);
                let lines = self.exponents.iter_mut().skip(line).take(each);
                lines.for_each(|kept| *kept = exponent as u8);
                line += each;
            }
        }
    }
}

#[cfg(test)]
mod tests;
