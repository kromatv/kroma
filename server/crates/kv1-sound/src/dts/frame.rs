use super::BANDS;
use crate::bits::Bits;

const SYNC: u32 = 0x7FFE_8001;
const WHOLE: u32 = 31;
const LAYOUTS: usize = 10;
const RATES: [u32; 16] = [
    0, 8_000, 16_000, 32_000, 0, 0, 11_025, 22_050, 44_100, 0, 0, 12_000, 24_000, 48_000, 0, 0,
];

/// What the header of a frame says.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) struct Frame {
    pub(super) size: usize,
    /// How many samples each band has.
    pub(super) slots: usize,
    pub(super) rate: u32,
    pub(super) layout: usize,
    pub(super) is_lossless: bool,
    pub(super) is_checked: bool,
    pub(super) has_range: bool,
    /// Whether every eight samples of the bands are followed by a mark.
    pub(super) is_marked: bool,
    /// How many samples of bass each eight samples of the bands come with.
    pub(super) bass: usize,
    /// Whether its bands go on from those of the frame before.
    pub(super) goes_on: bool,
    pub(super) is_exact: bool,
    /// Whether left and right, before and behind, are held as what they have in
    /// common and what they do not.
    pub(super) is_joined: [bool; 2],
    /// The bit what is coded begins on.
    pub(super) body: usize,
}

impl Frame {
    pub(super) fn read(bytes: &[u8]) -> Option<Self> {
        const LOSSLESS: u32 = 31;
        let mut bits = Bits::at(bytes, 0);
        let is_whole = bits.take(32) == SYNC && bits.flag() && bits.take(5) == WHOLE;
        let mut frame = Self {
            is_checked: bits.flag(),
            slots: bits.take(7) as usize + 1,
            size: bits.take(14) as usize + 1,
            layout: bits.take(6) as usize,
            rate: RATES[bits.take(4) as usize],
            is_lossless: bits.take(5) == LOSSLESS,
            ..Self::default()
        };
        let is_known = !bits.flag();
        frame.read_rest(&mut bits);
        (is_whole && is_known && frame.is_right()).then_some(frame)
    }

    fn read_rest(&mut self, bits: &mut Bits<'_>) {
        const SAID_OF_THE_FILE: usize = 3 + 4;
        const SAID_OF_THE_MASTER: usize = 4 + 2 + 3;
        self.has_range = bits.flag();
        bits.skip(SAID_OF_THE_FILE);
        self.is_marked = bits.flag();
        self.bass = 2 * bits.take(2) as usize;
        self.goes_on = bits.flag();
        bits.skip(16 * usize::from(self.is_checked));
        self.is_exact = bits.flag();
        bits.skip(SAID_OF_THE_MASTER);
        self.is_joined = [bits.flag(), bits.flag()];
        bits.skip(4);
        self.body = bits.passed();
    }

    fn is_right(&self) -> bool {
        const EIGHT: usize = 8;
        const SMALLEST: usize = 96;
        const MOST_BASS: usize = 4;
        self.slots.is_multiple_of(EIGHT)
            && self.size >= SMALLEST
            && self.layout < LAYOUTS
            && self.rate > 0
            && self.bass <= MOST_BASS
    }

    /// How many samples each channel has.
    pub(super) fn lasting(&self) -> usize {
        self.slots * BANDS
    }
}

#[cfg(test)]
mod tests;
