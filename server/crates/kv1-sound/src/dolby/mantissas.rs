use super::channel::Channel;
use super::noise::Noise;
use crate::bits::Bits;

// How many bits a line has from the sixth depth on.
const WIDTHS: [usize; 10] = [5, 6, 7, 8, 9, 10, 11, 12, 14, 16];

/// How much each exponent leaves of a line.
pub(super) static HALVED: [f32; 25] = halved();

const fn halved() -> [f32; 25] {
    let mut halved = [1f32; 25];
    let mut at = 1;
    while at < 25 {
        halved[at] = halved[at - 1] / 2.0;
        at += 1;
    }
    halved
}

/// The lines of one block, as they come one after the other. The coarsest ones
/// share a number, of which the rest is kept here for the lines that follow.
#[derive(Default)]
pub(super) struct Mantissas {
    three: Kept,
    five: Kept,
    eleven: Kept,
}

#[derive(Default)]
struct Kept {
    values: [f32; 2],
    count: usize,
}

impl Kept {
    // One of `LEVELS` levels, `EACH` of them in a number of `WIDTH` bits.
    #[inline(always)]
    fn next<const LEVELS: u32, const EACH: usize>(
        &mut self,
        bits: &mut Bits<'_>,
        width: usize,
    ) -> f32 {
        if self.count > 0 {
            self.count -= 1;
            return self.values[self.count];
        }
        let level = |number| level(number, LEVELS);
        let number = bits.take(width);
        self.count = EACH - 1;
        if EACH == 2 {
            self.values[0] = level(number % LEVELS);
            return level(number / LEVELS);
        }
        self.values = [level(number % LEVELS), level(number / LEVELS % LEVELS)];
        level(number / LEVELS / LEVELS)
    }
}

// The levels are as far from each other as from one below to one above zero.
#[inline(always)]
fn level(number: u32, levels: u32) -> f32 {
    (2 * number as i32 - (levels as i32 - 1)) as f32 / levels as f32
}

impl Mantissas {
    /// Reads the lines of `channel`. One that was given no bits is `noise`,
    /// where there is any.
    #[inline(always)]
    pub(super) fn read(
        &mut self,
        bits: &mut Bits<'_>,
        channel: &mut Channel,
        mut noise: Option<&mut Noise>,
    ) {
        let span = channel.span.clone();
        channel.lines[..span.start].fill(0.0);
        channel.lines[span.end..].fill(0.0);
        let depths = &channel.allocation.depths[span.clone()];
        let lines = channel.lines[span.clone()].iter_mut();
        for ((line, depth), exponent) in lines.zip(depths).zip(&channel.exponents[span]) {
            let value = match depth {
                0 => noise.as_mut().map_or(0.0, |noise| noise.next()),
                _ => self.next(bits, *depth),
            };
            *line = value * HALVED[usize::from(*exponent)];
        }
    }

    #[inline(always)]
    fn next(&mut self, bits: &mut Bits<'_>, depth: u8) -> f32 {
        match depth {
            1 => self.three.next::<3, 3>(bits, 5),
            2 => self.five.next::<5, 3>(bits, 7),
            3 => level(bits.take(3), 7),
            4 => self.eleven.next::<11, 2>(bits, 7),
            5 => level(bits.take(4), 15),
            _ => {
                let width = WIDTHS[usize::from(depth - 6).min(9)];
                bits.signed(width) as f32 / (1u32 << (width - 1)) as f32
            }
        }
    }
}

#[cfg(test)]
mod tests;
