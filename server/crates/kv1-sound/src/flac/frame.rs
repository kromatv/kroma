use crate::bits::Bits;

const SYNC: u32 = 0x7FFC;

/// What the header of a frame says.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Frame {
    /// How many samples each channel has.
    pub(super) lasting: usize,
    pub(super) channels: usize,
    pub(super) pair: Pair,
    /// How many bits a sample has, or `None` where the stream says it.
    pub(super) depth: Option<u32>,
    /// The bit its first channel begins on.
    pub(super) body: usize,
}

/// How the two channels of a frame are held.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Pair {
    Apart,
    LeftAndDifference,
    DifferenceAndRight,
    MiddleAndDifference,
}

impl Frame {
    pub(super) fn read(bytes: &[u8]) -> Option<Self> {
        let mut bits = Bits::at(bytes, 0);
        if bits.take(15) != SYNC {
            return None;
        }
        bits.skip(1);
        let (told, rate) = (bits.take(4), bits.take(4));
        let (channels, pair) = channels(bits.take(4))?;
        let depth = depth(bits.take(3))?;
        bits.skip(1);
        skip_number(&mut bits);
        let lasting = lasting(&mut bits, told)?;
        bits.skip(match rate {
            12 => 8,
            13 | 14 => 16,
            _ => 0,
        });
        bits.skip(8);
        Some(Self {
            lasting,
            channels,
            pair,
            depth,
            body: bits.passed(),
        })
    }
}

fn lasting(bits: &mut Bits<'_>, told: u32) -> Option<usize> {
    match told {
        0 => None,
        1 => Some(192),
        2..=5 => Some(144 << told),
        6 => Some(bits.take(8) as usize + 1),
        7 => Some(bits.take(16) as usize + 1),
        _ => Some(1 << told),
    }
}

fn channels(told: u32) -> Option<(usize, Pair)> {
    match told {
        0..8 => Some((told as usize + 1, Pair::Apart)),
        8 => Some((2, Pair::LeftAndDifference)),
        9 => Some((2, Pair::DifferenceAndRight)),
        10 => Some((2, Pair::MiddleAndDifference)),
        _ => None,
    }
}

fn depth(told: u32) -> Option<Option<u32>> {
    const DEPTHS: [Option<Option<u32>>; 8] = [
        Some(None),
        Some(Some(8)),
        Some(Some(12)),
        None,
        Some(Some(16)),
        Some(Some(20)),
        Some(Some(24)),
        Some(Some(32)),
    ];
    DEPTHS[told as usize]
}

// Its place in the stream is held as UTF-8 holds a letter.
fn skip_number(bits: &mut Bits<'_>) {
    let ones = (bits.take(8) as u8).leading_ones() as usize;
    bits.skip(8 * ones.saturating_sub(1));
}

#[cfg(test)]
mod tests;
