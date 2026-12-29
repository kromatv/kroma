use std::ops::RangeInclusive;

use super::MOST;
use super::unit::after;
use crate::bits::Bits;

/// Where a layer can be read from: what it holds from there on.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) struct Restart {
    /// The channels that are coded, and the last of those they are mixed into.
    pub(super) coded: RangeInclusive<usize>,
    pub(super) mixed: usize,
    /// Whether two channels of noise are mixed with them, or each matrix has its own.
    pub(super) has_noise_channels: bool,
    /// How loud the noise is, and what it begins with.
    pub(super) noise: u32,
    pub(super) seed: u32,
    pub(super) is_checked: bool,
    /// Which channel of the room each of them is.
    pub(super) places: [usize; MOST],
}

impl Restart {
    pub(super) fn read(bits: &mut Bits<'_>) -> Option<Self> {
        const SYNC: u32 = 0x18F5;
        let before = bits.clone();
        if bits.take(13) != SYNC {
            return None;
        }
        let has_noise_channels = !bits.flag();
        bits.skip(16);
        let [first, last, mixed] = [(); 3].map(|()| bits.take(4) as usize);
        let (noise, seed) = (bits.take(4), bits.take(23));
        bits.skip(19);
        let is_checked = bits.flag();
        bits.skip(24);
        let mut places = [0; MOST];
        for place in &mut places[..=mixed] {
            *place = bits.take(6) as usize;
        }
        let is_whole = check(before, bits.passed()) == bits.take(8) as u8;
        let is_read_here = first <= last && last <= mixed && mixed + 2 < MOST;
        (is_whole && is_read_here).then_some(Self {
            coded: first..=last,
            mixed,
            has_noise_channels,
            noise,
            seed,
            is_checked,
            places,
        })
    }
}

// The check of the bits from `at` up to `end`, the first of which are not a whole
// byte.
fn check(mut at: Bits<'_>, end: usize) -> u8 {
    const POLYNOMIAL: u8 = 0x1D;
    let first = at.take((end - at.passed()) % 8) as u8;
    let mut check = first;
    while at.passed() < end {
        check = after(POLYNOMIAL, check) ^ at.take(8) as u8;
    }
    check
}

#[cfg(test)]
mod tests;
