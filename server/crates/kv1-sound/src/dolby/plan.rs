use super::channel::{BASS, COUNT, SHARED};
use super::frame::Frame;
use super::tables::STRATEGIES;
use crate::bits::Bits;

pub(super) const MOST_BLOCKS: usize = 6;

/// What a frame says once for all of its blocks.
#[derive(Clone, Copy, Debug)]
pub(super) struct Plan {
    /// How the exponents of each channel come in each block, 0 being the ones of
    /// before.
    pub(super) strategies: [[u8; COUNT]; MOST_BLOCKS],
    /// Where the shared channel begins and ends.
    pub(super) sharing: [Option<bool>; MOST_BLOCKS],
    /// Which channels have their six blocks coded together.
    pub(super) is_adaptive: [bool; COUNT],
    /// How much is taken from around the edges of the bands made of others.
    pub(super) softened: [Option<u32>; COUNT],
    pub(super) offsets: Offsets,
    /// What each block may say.
    pub(super) tells: Tells,
}

/// How often the offsets of a frame are told.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Offsets {
    /// One for all the frame.
    Frame(i32),
    /// One for all channels, now and then.
    Block,
    /// One for each channel, now and then.
    Channel,
}

#[derive(Clone, Copy, Debug)]
pub(super) struct Tells {
    pub(super) shapes: bool,
    pub(super) noise: bool,
    pub(super) model: bool,
    pub(super) gains: bool,
    pub(super) changes: bool,
    pub(super) skipped: bool,
}

/// How many channels of the whole range each layout has.
const FULL: [usize; 8] = [2, 1, 2, 3, 3, 4, 4, 5];

impl Frame {
    /// The channels of the whole range, by their place.
    pub(super) fn full(&self) -> std::ops::RangeInclusive<usize> {
        1..=FULL[self.layout as usize]
    }

    /// Those that have lines of their own, the shared one where it `is_shared`.
    pub(super) fn coded(&self, is_shared: bool) -> impl Iterator<Item = usize> + use<> {
        let shared = is_shared.then_some(SHARED);
        shared
            .into_iter()
            .chain(self.full())
            .chain(self.has_bass.then_some(BASS))
    }
}

impl Offsets {
    fn read(bits: &mut Bits<'_>, told: u32) -> Self {
        match told {
            0 => Self::Frame(offset(bits)),
            2 => Self::Channel,
            _ => Self::Block,
        }
    }
}

impl Tells {
    fn read(bits: &mut Bits<'_>) -> Self {
        Self {
            shapes: bits.flag(),
            noise: bits.flag(),
            model: bits.flag(),
            gains: bits.flag(),
            changes: bits.flag(),
            skipped: bits.flag(),
        }
    }
}

impl Plan {
    /// The one of a plain frame, whose blocks say all there is to say.
    pub(super) const PLAIN: Self = Self {
        strategies: [[0; COUNT]; MOST_BLOCKS],
        sharing: [None; MOST_BLOCKS],
        is_adaptive: [false; COUNT],
        softened: [None; COUNT],
        offsets: Offsets::Channel,
        tells: Tells {
            shapes: true,
            noise: true,
            model: true,
            gains: true,
            changes: true,
            skipped: true,
        },
    };

    pub(super) fn read(bits: &mut Bits<'_>, frame: &Frame) -> Self {
        let mut plan = Self::PLAIN;
        let is_whole = frame.blocks as usize == MOST_BLOCKS;
        let by_block = !is_whole || bits.flag();
        let may_adapt = is_whole && bits.flag();
        let offsets = bits.take(2);
        let is_blurred = bits.flag();
        plan.tells = Tells::read(bits);
        let is_softened = bits.flag();
        if frame.layout > 1 {
            plan.read_sharing(bits, frame);
        }
        plan.read_strategies(bits, frame, by_block);
        if frame.is_convertible && (is_whole || bits.flag()) {
            bits.skip(5 * frame.full().count());
        }
        if may_adapt {
            plan.read_adaptive(bits, frame);
        }
        plan.offsets = Offsets::read(bits, offsets);
        plan.read_shapes(bits, frame, (is_blurred, is_softened));
        skip_starts(bits, frame);
        plan
    }

    fn read_shapes(
        &mut self,
        bits: &mut Bits<'_>,
        frame: &Frame,
        (is_blurred, is_softened): (bool, bool),
    ) {
        if is_blurred {
            frame.full().for_each(|_| bits.skip_told(18));
        }
        if is_softened {
            for softened in &mut self.softened[frame.full()] {
                *softened = bits.flag().then(|| bits.take(5));
            }
        }
    }

    fn read_sharing(&mut self, bits: &mut Bits<'_>, frame: &Frame) {
        for (at, sharing) in self.sharing[..frame.blocks as usize].iter_mut().enumerate() {
            let is_told = at == 0 || bits.flag();
            *sharing = is_told.then(|| bits.flag());
        }
    }

    // In how many blocks the shared channel is used, and in which.
    fn shared(&self) -> (usize, [bool; MOST_BLOCKS]) {
        let mut is_used = false;
        let used = self.sharing.map(|sharing| {
            is_used = sharing.unwrap_or(is_used);
            is_used
        });
        (used.into_iter().filter(|used| *used).count(), used)
    }

    fn read_strategies(&mut self, bits: &mut Bits<'_>, frame: &Frame, by_block: bool) {
        let blocks = frame.blocks as usize;
        let (count, shared) = self.shared();
        if by_block {
            for (strategies, is_shared) in self.strategies[..blocks].iter_mut().zip(shared) {
                let channels = is_shared.then_some(SHARED).into_iter().chain(frame.full());
                channels.for_each(|channel| strategies[channel] = bits.take(2) as u8);
            }
        } else {
            let channels = (count > 0)
                .then_some(SHARED)
                .into_iter()
                .chain(frame.full());
            for channel in channels {
                let all = STRATEGIES[bits.take(5) as usize];
                let each = self.strategies.iter_mut().zip(all);
                each.for_each(|(strategies, strategy)| strategies[channel] = strategy);
            }
        }
        if frame.has_bass {
            let blocks = self.strategies[..blocks].iter_mut();
            blocks.for_each(|strategies| strategies[BASS] = bits.take(1) as u8);
        }
    }

    // Only a channel whose exponents come once can be adaptive.
    fn read_adaptive(&mut self, bits: &mut Bits<'_>, frame: &Frame) {
        let (shared, _) = self.shared();
        for channel in frame.coded(shared == MOST_BLOCKS) {
            let comes = |(strategies, sharing): (&[u8; COUNT], &Option<bool>)| {
                strategies[channel] != 0 || channel == SHARED && sharing.is_some()
            };
            let blocks = self.strategies.iter().zip(&self.sharing);
            let count = blocks.filter(|block| comes(*block)).count();
            self.is_adaptive[channel] = count == 1 && bits.flag();
        }
    }
}

/// The offset of all channels.
fn offset(bits: &mut Bits<'_>) -> i32 {
    let coarse = coarse_offset(bits);
    fine_offset(bits, coarse)
}

pub(super) fn coarse_offset(bits: &mut Bits<'_>) -> i32 {
    (bits.take(6) as i32 - 15) << 4
}

pub(super) fn fine_offset(bits: &mut Bits<'_>, coarse: i32) -> i32 {
    (coarse + bits.take(4) as i32) << 2
}

// Where each block starts in the frame, for a reader that wants only some.
fn skip_starts(bits: &mut Bits<'_>, frame: &Frame) {
    if frame.blocks > 1 && bits.flag() {
        let words = frame.size as u32 / 2;
        let width = 4 + u32::BITS - (words - 1).leading_zeros();
        bits.skip(((frame.blocks - 1) * width) as usize);
    }
}

#[cfg(test)]
mod tests;
