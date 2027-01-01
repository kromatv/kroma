mod books;
mod levels;

use super::bands::Bands;
use super::grid::Grid;
use super::head::Head;
use crate::bits::Bits;
use books::{Kind, Steps};
use levels::{Coded, Levels};

/// What a frame tells of the high notes of one channel.
pub(super) struct Told {
    pub(super) grid: Grid,
    /// How loud each band of each part is, as an energy.
    pub(super) loud: Levels<f32>,
    /// How much noise there is in each, against the rest of it.
    pub(super) noise: Levels<f32>,
    /// How much of the tones each band of noise takes over from the low notes.
    pub(super) calm: Vec<u8>,
    /// Which of the fine bands a tone is put in.
    pub(super) tones: Vec<bool>,
}

/// What the channels of an element told last, which the next frame may begin from.
#[derive(Clone, Default)]
pub(super) struct Last {
    /// For each channel, in which bands, and how loud each was.
    loud: [(bool, Vec<i32>); 2],
    noise: [Vec<i32>; 2],
    /// Whether each was told by itself since the track is read, and not only by how it
    /// changes.
    is_known: [[bool; 2]; 2],
}

/// What the numbers of a frame are read with.
struct Reading<'a, 'b> {
    bits: &'a mut Bits<'b>,
    bands: &'a Bands,
    last: &'a mut Last,
    is_coarse: bool,
}

/// What one channel tells before its levels: when, and for each part of the sound and
/// of the noise whether it goes on from the one before.
struct Plan {
    grid: Grid,
    by_time: [Vec<bool>; 2],
    calm: Vec<u8>,
}

/// The high notes of as many channels as there are, or of none before all of them are
/// known. `None` where they are damaged.
pub(super) fn read(
    bits: &mut Bits<'_>,
    (head, bands): (&Head, &Bands),
    (count, last): (usize, &mut Last),
) -> Option<Vec<Told>> {
    const UNUSED: usize = 4;
    bits.skip_told(UNUSED * count);
    let is_coupled = count == 2 && bits.flag();
    let plans = plans(bits, bands, (count, is_coupled))?;
    let is_known = last.follow(&plans);
    let mut reading = Reading {
        bits,
        bands,
        last,
        is_coarse: head.is_coarse,
    };
    let coded = reading.levels(&plans, is_coupled)?;
    let tones: Vec<_> = (0..count).map(|_| tones(bits, bands)).collect();
    let levels = match &coded[..] {
        [both, side] if is_coupled => levels::set_apart(both, side).to_vec(),
        alone => alone.iter().map(Coded::alone).collect(),
    };
    let each = plans.into_iter().zip(levels).zip(tones);
    let told = each.map(|((plan, levels), tones)| plan.told(levels, tones));
    Some(if is_known { told.collect() } else { Vec::new() })
}

impl Plan {
    fn told(self, (loud, noise): (Levels<f32>, Levels<f32>), tones: Vec<bool>) -> Told {
        Told {
            grid: self.grid,
            loud,
            noise,
            calm: self.calm,
            tones,
        }
    }
}

fn plans(
    bits: &mut Bits<'_>,
    bands: &Bands,
    (count, is_coupled): (usize, bool),
) -> Option<Vec<Plan>> {
    let apart = if is_coupled { 1 } else { count };
    let grids: Vec<Grid> = (0..apart)
        .map(|_| Grid::read(bits))
        .collect::<Option<_>>()?;
    let grids: Vec<Grid> = grids.into_iter().cycle().take(count).collect();
    let by_time: Vec<_> = grids
        .iter()
        .map(|grid| [grid.is_fine.len(), grid.noise.len() - 1].map(|parts| flags(bits, parts)))
        .collect();
    let bands = bands.noise.len() - 1;
    let calm: Vec<Vec<u8>> = (0..apart)
        .map(|_| (0..bands).map(|_| bits.take(2) as u8).collect())
        .collect();
    let each = grids
        .into_iter()
        .zip(by_time)
        .zip(calm.into_iter().cycle())
        .map(|((grid, by_time), calm)| Plan {
            grid,
            by_time,
            calm,
        });
    Some(each.collect())
}

fn flags(bits: &mut Bits<'_>, count: usize) -> Vec<bool> {
    (0..count).map(|_| bits.flag()).collect()
}

fn tones(bits: &mut Bits<'_>, bands: &Bands) -> Vec<bool> {
    let count = bands.fine.len() - 1;
    if bits.flag() {
        flags(bits, count)
    } else {
        vec![false; count]
    }
}

impl Last {
    // Says whether all that `plans` go on from is known.
    fn follow(&mut self, plans: &[Plan]) -> bool {
        for (known, plan) in self.is_known.iter_mut().zip(plans) {
            let kinds = known.iter_mut().zip(&plan.by_time);
            kinds.for_each(|(is_known, by_time)| *is_known |= !by_time[0]);
        }
        self.is_known[..plans.len()]
            .iter()
            .flatten()
            .all(|known| *known)
    }
}

impl Reading<'_, '_> {
    // All the levels, which two channels that are told together have one after another.
    fn levels(&mut self, plans: &[Plan], is_coupled: bool) -> Option<Vec<Coded>> {
        let each = || plans.iter().enumerate();
        let kind = |channel| {
            if is_coupled && channel == 1 {
                Kind::Side
            } else {
                Kind::Loud
            }
        };
        if is_coupled {
            let both = each().map(|(at, plan)| {
                let loud = self.loud((at, kind(at)), plan)?;
                Some((loud, self.noise((at, kind(at)), plan)?))
            });
            let both: Vec<_> = both.collect::<Option<_>>()?;
            return Some(Coded::all(plans, both, self.is_coarse));
        }
        let loud: Vec<_> = each()
            .map(|(at, plan)| self.loud((at, kind(at)), plan))
            .collect::<Option<_>>()?;
        let noise: Vec<_> = each()
            .map(|(at, plan)| self.noise((at, kind(at)), plan))
            .collect::<Option<_>>()?;
        let both = loud.into_iter().zip(noise).collect();
        Some(Coded::all(plans, both, self.is_coarse))
    }

    fn loud(&mut self, (channel, kind): (usize, Kind), plan: &Plan) -> Option<Vec<Vec<i32>>> {
        let steps = Steps::of_loudness(kind, self.is_coarse && !plan.grid.is_whole);
        let (was_fine, last) = &mut self.last.loud[channel];
        let each = plan.grid.is_fine.iter().zip(&plan.by_time[0]);
        let parts = each.map(|(is_fine, by_time)| {
            let edges = self.bands.told(*is_fine);
            *last = if *by_time {
                let before = moved(last, self.bands.told(*was_fine), edges);
                steps.by_time(self.bits, &before)
            } else {
                steps.by_band(self.bits, edges.len() - 1)
            };
            *was_fine = *is_fine;
            levels::are_likely(last).then(|| last.clone())
        });
        parts.collect()
    }

    fn noise(&mut self, (channel, kind): (usize, Kind), plan: &Plan) -> Option<Vec<Vec<i32>>> {
        let steps = Steps::of_noise(kind);
        let count = self.bands.noise.len() - 1;
        let last = &mut self.last.noise[channel];
        let parts = plan.by_time[1].iter().map(|by_time| {
            *last = if *by_time {
                last.resize(count, 0);
                steps.by_time(self.bits, last)
            } else {
                steps.by_band(self.bits, count)
            };
            levels::are_likely(last).then(|| last.clone())
        });
        parts.collect()
    }
}

// What was told in some bands, as if it had been in others: each has the level of the one
// that its first is in. Nothing is as quiet as can be.
fn moved(levels: &[i32], from: &[usize], to: &[usize]) -> Vec<i32> {
    let first = &to[..to.len() - 1];
    let level = |edge: &usize| {
        let at = from.partition_point(|from| from <= edge);
        levels.get(at.saturating_sub(1)).copied().unwrap_or(0)
    };
    first.iter().map(level).collect()
}

#[cfg(test)]
mod tests;
