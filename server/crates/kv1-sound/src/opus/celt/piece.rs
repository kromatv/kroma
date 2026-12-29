use super::angle::{Angle, Cut, Kind, RIGHT};
use super::costs::{self, Costs};
use super::pulses;
use super::turning::{Blocks, Spread, WIDEST, pair};
use crate::opus::range::Packed;

const BIT: i32 = 8;

/// The lines of a band, or of a part of one, still to read.
#[derive(Clone, Copy)]
pub(super) struct Piece {
    /// What it may take, in eighths of a bit.
    pub(super) bits: i32,
    /// 2 to the power of this times as many lines as in the shortest frame.
    pub(super) size: i32,
    pub(super) blocks: usize,
    pub(super) gain: f32,
    /// Which of its blocks there is something to fill with, a bit for each.
    pub(super) filled: u32,
}

impl Piece {
    fn halves(self, gains: [f32; 2]) -> [Self; 2] {
        let blocks = self.blocks.div_ceil(2);
        let filled = match self.blocks {
            1 => self.filled & 1 | self.filled << 1,
            _ => self.filled,
        };
        let all = (1 << blocks) - 1;
        std::array::from_fn(|at| Self {
            bits: 0,
            size: self.size - 1,
            blocks,
            gain: self.gain * gains[at],
            filled: (filled >> (at * blocks)) & (all * u32::from(gains[at] > 0.0)),
        })
    }
}

// The lines as they were before their blocks were cut `apart` times or put
// `together`, and which blocks have something in them then.
fn put_back(
    lines: Lines,
    (mut found, mut blocks): (u32, usize),
    (apart, together): (usize, usize),
) -> u32 {
    for _ in 0..apart {
        blocks /= 2;
        found |= found >> blocks;
        pair(lines, blocks);
    }
    for step in 0..together {
        found = doubled(found);
        pair(lines, 1 << step);
    }
    found & ((1 << (blocks << together)) - 1)
}

/// The lines of a half of a band, what they may be filled from, and how it is read.
pub(super) struct Half<'l, Low>(pub(super) &'l mut [f32], pub(super) Low, pub(super) Piece);

/// What reads the lines of a band, and what stays the same for all its parts.
pub(super) struct Reading<'a, 'bytes> {
    pub(super) packed: &'a mut Packed<'bytes>,
    pub(super) seed: &'a mut u32,
    pub(super) spread: Spread,
    pub(super) band: usize,
    /// What the frame has left, in eighths of a bit.
    pub(super) left: i32,
    /// How many times the blocks are cut (below none) or put together.
    pub(super) change: i32,
    /// Whether a channel may be the other turned round, which one speaker would
    /// make nothing of.
    pub(super) keeps_turns: bool,
}

type Lines<'l> = &'l mut [f32];
pub(super) type Low<'l> = Option<&'l mut [f32]>;

impl Reading<'_, '_> {
    /// Reads all the lines of a band, `low` being lines below it to fill it with
    /// where it has none. Gives which of its blocks have something in them.
    pub(super) fn whole(&mut self, lines: Lines, low: Low, piece: Piece) -> u32 {
        if let [line] = lines {
            *line = self.sign();
            return 1;
        }
        let together = self.change.max(0) as usize;
        let mut now = Piece {
            blocks: piece.blocks >> together,
            ..piece
        };
        let low = low.unwrap_or_default();
        for step in 0..together {
            now.filled = halved(now.filled);
            pair(low, 1 << step);
        }
        let apart = self.cut_blocks(&mut now, lines.len(), low);
        let blocks = Blocks {
            count: now.blocks << together,
            are_mixed: piece.blocks == 1,
        };
        if now.blocks > 1 && !low.is_empty() {
            blocks.part(low);
        }
        let low = Some(&*low).filter(|low| !low.is_empty());
        let found = self.piece(lines, low, now);
        if now.blocks > 1 {
            blocks.join(lines);
        }
        put_back(lines, (found, now.blocks), (apart, together))
    }

    // Cuts the blocks in halves as often as was asked, and says how often.
    fn cut_blocks(&self, now: &mut Piece, lines: usize, low: Lines) -> usize {
        let mut apart = 0;
        while apart < -self.change && (lines / now.blocks).is_multiple_of(2) {
            pair(low, now.blocks);
            now.filled |= now.filled << now.blocks;
            now.blocks *= 2;
            apart += 1;
        }
        apart as usize
    }

    /// The only line of a band, which is as loud as the band.
    pub(super) fn sign(&mut self) -> f32 {
        if self.left < BIT {
            return 1.0;
        }
        self.left -= BIT;
        1.0 - 2.0 * self.packed.raw(1) as f32
    }

    fn piece(&mut self, lines: Lines, low: Option<&[f32]>, piece: Piece) -> u32 {
        let costs = Costs::of(self.band, piece.size);
        if piece.size >= 0 && lines.len() > 2 && piece.bits > costs.most() + 12 {
            return self.halves(lines, low, piece);
        }
        let mut count = costs.nearest(piece.bits);
        while count > 0 && self.left < costs.cost(count) {
            count -= 1;
        }
        self.left -= costs.cost(count);
        match costs::pulses(count) {
            0 => self.fill(lines, low, piece),
            pulses => self.pulses(lines, pulses, piece),
        }
    }

    fn halves(&mut self, lines: Lines, low: Option<&[f32]>, piece: Piece) -> u32 {
        let half = lines.len() / 2;
        let kinds = [Kind::Lines, Kind::Blocks];
        let cut = Cut {
            band: self.band,
            lines: half,
            size: piece.size - 1,
            bits: piece.bits,
            kind: kinds[usize::from(piece.blocks > 1)],
        };
        let angle = Angle::read(self.packed, &cut, self.left);
        let [one, other] = piece.halves(angle.gains());
        let (first, second) = lines.split_at_mut(half);
        let (below, above) = low.map(|low| low.split_at(half)).unzip();
        let halves = [Half(first, below, one), Half(second, above, other)];
        let shares = (shares(&angle, &cut, piece.bits - angle.spent), angle.angle);
        self.left -= angle.spent;
        let [first, second] = self.both(halves, shares, |reading, Half(lines, low, piece)| {
            reading.piece(lines, low, piece)
        });
        first | second << (piece.blocks / 2)
    }

    /// Reads the two halves of a band, the one that has more bits first, which
    /// leaves what it does not take to the other.
    pub(super) fn both<Low>(
        &mut self,
        [mut first, mut second]: [Half<'_, Low>; 2],
        (shares, angle): ([i32; 2], i32),
        read: impl Fn(&mut Self, Half<'_, Low>) -> u32,
    ) -> [u32; 2] {
        let before = self.left;
        let more = |left: i32, share: i32, is_none: bool| match share - (before - left) {
            more @ 25.. if !is_none => more - 24,
            _ => 0,
        };
        let [first_bits, second_bits] = shares;
        if first_bits >= second_bits {
            first.2.bits = first_bits;
            let found = read(self, first);
            second.2.bits = second_bits + more(self.left, first_bits, angle == 0);
            [found, read(self, second)]
        } else {
            second.2.bits = second_bits;
            let found = read(self, second);
            first.2.bits = first_bits + more(self.left, second_bits, angle == RIGHT);
            [read(self, first), found]
        }
    }

    fn pulses(&mut self, lines: Lines, count: usize, piece: Piece) -> u32 {
        let mut pulses = [0; WIDEST];
        let pulses = &mut pulses[..lines.len()];
        let energy = pulses::read(self.packed, count, pulses);
        let gain = piece.gain / energy.sqrt();
        for (line, pulse) in lines.iter_mut().zip(&*pulses) {
            *line = gain * *pulse as f32;
        }
        self.spread.turn(lines, (piece.blocks, count));
        let each = lines.len() / piece.blocks;
        let blocks = pulses.chunks_exact(each).enumerate();
        blocks.fold(0, |found, (block, pulses)| {
            found | u32::from(pulses.iter().any(|pulse| *pulse != 0)) << block
        })
    }

    // Without a pulse a band is made of what is below it, or of noise.
    fn fill(&mut self, lines: Lines, low: Option<&[f32]>, piece: Piece) -> u32 {
        if piece.filled == 0 {
            lines.fill(0.0);
            return 0;
        }
        let found = match low {
            Some(low) => {
                for (line, low) in lines.iter_mut().zip(low) {
                    let is_up = next(self.seed) & 0x8000 != 0;
                    *line = low + if is_up { 1.0 / 256.0 } else { -1.0 / 256.0 };
                }
                piece.filled
            }
            None => {
                let mut noise = || (next(self.seed) as i32 >> 20) as f32;
                lines.fill_with(&mut noise);
                (1 << piece.blocks) - 1
            }
        };
        level(lines, piece.gain);
        found
    }
}

/// What each half of a band takes of `bits`, by how loud it is.
pub(super) fn shares(angle: &Angle, cut: &Cut, bits: i32) -> [i32; 2] {
    let mut balance = angle.balance(cut.lines);
    if cut.kind == Kind::Blocks && angle.angle & (RIGHT - 1) != 0 {
        balance = match angle.angle > RIGHT / 2 {
            true => balance - (balance >> (4 - cut.size)),
            false => 0.min(balance + ((cut.lines as i32 * BIT) >> (5 - cut.size))),
        };
    }
    let first = ((bits - balance) / 2).min(bits).max(0);
    [first, bits - first]
}

/// The next number that no one could guess, but the encoder gets too.
#[inline]
pub(super) fn next(seed: &mut u32) -> u32 {
    *seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
    *seed
}

/// Makes the lines of a band as loud as `gain` in all.
pub(super) fn level(lines: Lines, gain: f32) {
    let energy: f32 = lines.iter().map(|line| line * line).sum();
    let gain = gain / (1e-15 + energy).sqrt();
    lines.iter_mut().for_each(|line| *line *= gain);
}

// Each two of eight blocks are put together, what is in either is in both.
fn halved(blocks: u32) -> u32 {
    (0..4).fold(0, |halved, block| {
        halved | u32::from(blocks >> (2 * block) & 3 != 0) << block
    })
}

fn doubled(blocks: u32) -> u32 {
    (0..4).fold(0, |doubled, block| {
        doubled | ((blocks >> block & 1) * 3) << (2 * block)
    })
}

#[cfg(test)]
mod tests;
