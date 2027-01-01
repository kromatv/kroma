mod finest;
mod patches;

use std::ops::Range;

use super::head::Head;
use super::split::LOWS;
pub(super) use patches::Patch;

/// The most bands that noise is told in.
pub(super) const MOST_NOISE: usize = 5;

/// The bands that the high notes are told and made in. Each list is where they begin and
/// where the last ends.
pub(super) struct Bands {
    pub(super) fine: Vec<usize>,
    /// Two by two.
    pub(super) wide: Vec<usize>,
    pub(super) noise: Vec<usize>,
    /// Those that may be made so much louder, and no more.
    pub(super) limits: Vec<usize>,
    pub(super) patches: Vec<Patch>,
}

impl Bands {
    /// Those `head` asks for, or `None` where it asks for some that cannot be.
    pub(super) fn of(head: &Head, rate: u32) -> Option<Self> {
        let finest = finest::edges(&head.cut, rate)?;
        let fine = finest.get(head.cut.skipped.into()..)?.to_vec();
        if fine.first().is_none_or(|first| *first > LOWS) {
            return None;
        }
        let wide = every_second(&fine)?;
        let noise = noise(&wide, head.cut.noise)?;
        let patches = patches::patches(&finest, fine[0], rate)?;
        Some(Self {
            limits: limits(&wide, &patches, head.limits.bands),
            fine,
            wide,
            noise,
            patches,
        })
    }

    /// All that are made.
    pub(super) fn all(&self) -> Range<usize> {
        self.fine[0]..self.fine[self.fine.len() - 1]
    }

    pub(super) fn told(&self, is_fine: bool) -> &[usize] {
        if is_fine { &self.fine } else { &self.wide }
    }
}

// Every second edge, the last and the first always.
fn every_second(fine: &[usize]) -> Option<Vec<usize>> {
    let (first, _) = fine.split_first()?;
    let odd = (fine.len() - 1) % 2;
    let from = if odd == 1 { 1 } else { 2 };
    let others = fine.iter().skip(from).step_by(2);
    let wide: Vec<usize> = std::iter::once(first).chain(others).copied().collect();
    (wide.len() > 1).then_some(wide)
}

fn noise(wide: &[usize], an_octave: u8) -> Option<Vec<usize>> {
    let (first, last) = (wide[0], wide[wide.len() - 1]);
    let octaves = (last as f32 / first as f32).log2();
    let count = ((f32::from(an_octave) * octaves).round() as usize).max(1);
    let mut at = 0;
    let mut edges = vec![first];
    for left in (1..=count).rev() {
        at += (wide.len() - 1 - at) / left;
        edges.push(wide[at]);
    }
    (count <= MOST_NOISE).then_some(edges)
}

fn limits(wide: &[usize], patches: &[Patch], bands: u8) -> Vec<usize> {
    const AN_OCTAVE: [f32; 4] = [0.0, 1.2, 2.0, 3.0];
    const LEAST: f32 = 0.49;
    let (first, last) = (wide[0], wide[wide.len() - 1]);
    if bands == 0 {
        return vec![first, last];
    }
    let seams: Vec<usize> = patches.iter().map(|patch| patch.to.end).collect();
    let is_seam = |edge: &usize| *edge == first || seams.contains(edge);
    let (_, inner) = seams.split_last().unwrap_or((&last, &[]));
    let mut edges = [wide, inner].concat();
    edges.sort_unstable();
    let mut at = 1;
    while let [before, edge] = *edges.get(at - 1..=at).unwrap_or_default() {
        let octaves = (edge as f32 / before as f32).log2();
        let is_wide = octaves * AN_OCTAVE[usize::from(bands)] >= LEAST;
        let is_told_apart = edge > before && is_seam(&edge);
        if is_wide || (is_told_apart && is_seam(&before)) {
            at += 1;
        } else {
            edges.remove(at - usize::from(is_told_apart));
        }
    }
    edges
}

#[cfg(test)]
mod tests;
