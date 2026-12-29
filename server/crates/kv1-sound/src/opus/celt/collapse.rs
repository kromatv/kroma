use super::bands::{Found, Plan};
use super::energy::Levels;
use super::piece::{level, next};
use super::tables::BANDS;

const SILENT: f32 = -28.0;

/// How loud the bands were in the last two frames of long blocks, or less where
/// one of short blocks was quieter since.
pub(super) struct Loudness {
    before: Levels,
    earlier: Levels,
}

impl Loudness {
    pub(super) fn new() -> Self {
        Self {
            before: [[SILENT; BANDS]; 2],
            earlier: [[SILENT; BANDS]; 2],
        }
    }

    pub(super) fn follow(&mut self, levels: &Levels, has_short_blocks: bool) {
        if !has_short_blocks {
            self.earlier = self.before;
            self.before = *levels;
            return;
        }
        for (before, levels) in self.before.iter_mut().zip(levels) {
            let both = before.iter_mut().zip(levels);
            both.for_each(|(before, level)| *before = before.min(*level));
        }
    }

    pub(super) fn forget(&mut self, channel: usize, band: usize) {
        self.before[channel][band] = SILENT;
        self.earlier[channel][band] = SILENT;
    }

    // The quieter of what the band was before, in the louder channel of two
    // where the frame has one.
    fn least(&self, (channel, band): (usize, usize), channels: usize) -> f32 {
        let of = |levels: &Levels| match channels {
            1 => levels[0][band].max(levels[1][band]),
            _ => levels[channel][band],
        };
        of(&self.before).min(of(&self.earlier))
    }

    /// Puts some noise in the short blocks of a band that have nothing in them,
    /// which would be heard as holes.
    pub(super) fn mend(
        &self,
        (plan, found, levels): (&Plan, &Found, &Levels),
        seed: &mut u32,
        lines: &mut [Vec<f32>; 2],
    ) {
        let shape = plan.shape;
        for band in shape.bands.clone() {
            let count = shape.lines(band).len() as i32;
            let depth = (1 + plan.allocation.shapes[band]) / count;
            let most = 0.5 * (-0.125 * depth as f32).exp2();
            for channel in 0..shape.channels {
                let least = self.least((channel, band), shape.channels);
                let louder = (levels[channel][band] - least).max(0.0);
                let longest = if shape.size == 3 { 2f32.sqrt() } else { 1.0 };
                let noise = (2.0 * longest * (-louder).exp2()).min(most) / (count as f32).sqrt();
                let lines = &mut lines[channel][shape.lines(band)];
                let empty = !found[band][channel] & ((1 << plan.blocks) - 1);
                fill(lines, (empty, plan.blocks), (noise, seed));
                if empty != 0 {
                    level(lines, 1.0);
                }
            }
        }
    }
}

fn fill(lines: &mut [f32], (empty, blocks): (u32, usize), (noise, seed): (f32, &mut u32)) {
    for block in (0..blocks).filter(|block| empty >> block & 1 != 0) {
        for line in lines[block..].iter_mut().step_by(blocks) {
            let is_up = next(seed) & 0x8000 != 0;
            *line = if is_up { noise } else { -noise };
        }
    }
}

#[cfg(test)]
mod tests;
