use super::allocation::Allocation;
use super::angle::Kind;
use super::channels::Fill;
use super::piece::{Piece, Reading};
use super::shape::Shape;
use super::tables::{BANDS, EDGES};
use super::turning::{Spread, WIDEST};
use crate::opus::range::Packed;

const MOST: usize = 800;

/// Which blocks of each band of each channel have something in them.
pub(super) type Found = [[u32; 2]; BANDS];

/// What a frame says of its bands before their lines.
pub(super) struct Plan<'a> {
    pub(super) shape: &'a Shape,
    pub(super) allocation: &'a Allocation,
    pub(super) changes: [i32; BANDS],
    pub(super) spread: Spread,
    pub(super) blocks: usize,
    /// All the bits there are for them, in eighths of a bit.
    pub(super) total: i32,
    pub(super) keeps_turns: bool,
}

/// The lines of the bands already read, to fill others with.
pub(super) struct Lower([[f32; MOST]; 2]);

struct Bands<'a> {
    plan: &'a Plan<'a>,
    lower: &'a mut [[f32; MOST]; 2],
    found: Found,
    balance: i32,
    /// The last band there is enough of below to fill one with.
    source: Option<usize>,
    had_enough: bool,
}

struct Next {
    band: usize,
    bits: i32,
    left: i32,
    low: Option<usize>,
    filled: [u32; 2],
}

impl Lower {
    pub(super) fn new() -> Self {
        Self([[0.0; MOST]; 2])
    }

    /// Reads the lines of every band, each band as loud as 1 in all.
    pub(super) fn read(
        &mut self,
        (packed, seed): (&mut Packed, &mut u32),
        plan: &Plan,
        lines: &mut [Vec<f32>; 2],
    ) -> Found {
        let mut bands = Bands {
            plan,
            lower: &mut self.0,
            found: [[0; 2]; BANDS],
            balance: plan.allocation.balance,
            source: None,
            had_enough: true,
        };
        for band in plan.shape.bands.clone() {
            let next = bands.next(packed, band);
            let mut reading = Reading {
                packed: &mut *packed,
                seed: &mut *seed,
                spread: plan.spread,
                band,
                left: next.left,
                change: plan.changes[band],
                keeps_turns: plan.keeps_turns,
            };
            bands.found[band] = bands.read(&mut reading, &next, lines);
        }
        bands.found
    }
}

impl Bands<'_> {
    fn next(&mut self, packed: &Packed, band: usize) -> Next {
        let Allocation { shapes, coded, .. } = self.plan.allocation;
        let told = packed.told_eighths();
        if band != self.plan.shape.bands.start {
            self.balance -= told;
        }
        let left = self.plan.total - told - 1;
        let bits = match coded.saturating_sub(band) {
            0 => 0,
            after => {
                let more = self.balance / after.min(3) as i32;
                (shapes[band] + more).min(left + 1).clamp(0, 16_383)
            }
        };
        self.balance += shapes[band] + told;
        self.find_source(band);
        let (low, filled) = self.low(band);
        self.had_enough = bits > (self.plan.shape.lines(band).len() as i32) << 3;
        Next {
            band,
            bits,
            left,
            low,
            filled,
        }
    }

    fn find_source(&mut self, band: usize) {
        let shape = self.plan.shape;
        let first = shape.bands.start;
        let lines = shape.lines(band);
        let start = shape.lines(first).start;
        let is_enough = lines.start >= start + lines.len() || band == first + 1;
        if band > first && is_enough && (self.had_enough || self.source.is_none()) {
            self.source = Some(band);
        }
        if band == first + 1 {
            self.repeat_first(first);
        }
    }

    // The second band may be wider than the first, which is all there is.
    fn repeat_first(&mut self, first: usize) {
        let shape = self.plan.shape;
        let (one, two) = (shape.lines(first), shape.lines(first + 1));
        let more = two.len() - one.len();
        for lower in self.lower.iter_mut().take(shape.channels) {
            lower.copy_within(one.end - more..one.end, one.end);
        }
    }

    // Where what fills `band` starts, and which blocks of it have something.
    fn low(&self, band: usize) -> (Option<usize>, [u32; 2]) {
        let Plan {
            shape,
            spread,
            blocks,
            ..
        } = self.plan;
        let is_spread = *spread != Spread::Aggressive || *blocks > 1 || self.plan.changes[band] < 0;
        let Some(source) = self.source.filter(|_| is_spread) else {
            return (None, [(1 << blocks) - 1; 2]);
        };
        let edge = |band: usize| EDGES[band] << shape.size;
        let wide = shape.lines(band).len();
        let from = edge(shape.bands.start).max(edge(source).saturating_sub(wide));
        let first = (0..source).rfind(|band| edge(*band) <= from).unwrap_or(0);
        let last = (source..band)
            .find(|band| edge(*band) >= from + wide)
            .unwrap_or(band);
        let both = self.found[first..last.max(first + 1)].iter();
        let filled = both.fold([0; 2], |[left, right], found| {
            [left | found[0], right | found[1]]
        });
        (Some(from), filled)
    }

    fn read(&mut self, reading: &mut Reading, next: &Next, lines: &mut [Vec<f32>; 2]) -> [u32; 2] {
        let Plan {
            shape, allocation, ..
        } = self.plan;
        let at = shape.lines(next.band);
        let is_apart = allocation.is_apart && next.band < allocation.shared;
        if allocation.is_apart && next.band == allocation.shared {
            self.bring_together(at.start);
        }
        let mut piece = Piece {
            bits: next.bits,
            size: shape.size as i32,
            blocks: self.plan.blocks,
            gain: 1.0,
            filled: next.filled[0] | next.filled[1],
        };
        if !is_apart {
            return [self.read_joined(reading, (next, piece), lines); 2];
        }
        let mut scratch = [0.0; WIDEST];
        piece.bits /= 2;
        std::array::from_fn(|channel| {
            piece.filled = next.filled[channel];
            let mut fill = self.fill(next.low, channel, (&at, &mut scratch));
            reading.channel(&mut lines[channel][at.clone()], &mut fill, piece)
        })
    }

    fn read_joined(
        &mut self,
        reading: &mut Reading,
        (next, piece): (&Next, Piece),
        lines: &mut [Vec<f32>; 2],
    ) -> u32 {
        let Plan {
            shape, allocation, ..
        } = self.plan;
        let at = shape.lines(next.band);
        let mut scratch = [0.0; WIDEST];
        let mut fill = self.fill(next.low, 0, (&at, &mut scratch));
        let [first, second] = lines;
        let first = &mut first[at.clone()];
        if shape.channels == 1 {
            return reading.channel(first, &mut fill, piece);
        }
        let kind = match next.band >= allocation.shared {
            true => Kind::Shared,
            false => Kind::Channels,
        };
        reading.channels([first, &mut second[at]], &mut fill, (piece, kind))
    }

    fn fill<'l>(
        &'l mut self,
        low: Option<usize>,
        channel: usize,
        (at, scratch): (&std::ops::Range<usize>, &'l mut [f32; WIDEST]),
    ) -> Fill<'l> {
        let lower = &mut self.lower[channel];
        let low = low.map(|from| {
            let low = &mut scratch[..at.len()];
            low.copy_from_slice(&lower[from..][..at.len()]);
            low
        });
        Fill {
            low,
            kept: &mut lower[at.clone()],
        }
    }

    // From here on both channels are filled with the same.
    fn bring_together(&mut self, to: usize) {
        let from = EDGES[self.plan.shape.bands.start] << self.plan.shape.size;
        let [first, second] = &mut *self.lower;
        let both = first[from..to].iter_mut().zip(&second[from..to]);
        both.for_each(|(one, other)| *one = 0.5 * (*one + other));
    }
}

#[cfg(test)]
mod tests;
