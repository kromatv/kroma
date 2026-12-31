//! What a channel shapes its noise with in time (TNS), undone.

use std::f32::consts::FRAC_PI_2;
use std::ops::Range;

use super::shape::Shape;
use crate::bits::Bits;

/// Each of the lines it goes over is told by those before it, or by those after.
pub(super) struct Filter {
    lines: Range<usize>,
    is_downward: bool,
    weights: Vec<f32>,
}

/// The filters of all the blocks of a channel, which leave the bands from the one at
/// `highest` on as they are. `None` where one is longer than there are.
pub(super) fn filters(bits: &mut Bits<'_>, shape: &Shape, highest: usize) -> Option<Vec<Filter>> {
    let (count, length, order) = if shape.is_short() {
        (1, 4, 3)
    } else {
        (2, 6, 5)
    };
    let (blocks, lines) = shape.blocks();
    let edges = shape.edges();
    let edge = |band: usize| usize::from(edges[band.min(highest).min(shape.bands)]);
    let mut filters = Vec::new();
    for block in 0..blocks {
        let count = bits.take(count);
        let finer = if count > 0 { bits.take(1) as usize } else { 0 };
        let mut top = edges.len() - 1;
        for _ in 0..count {
            let bottom = top.saturating_sub(bits.take(length) as usize);
            let order = bits.take(order) as usize;
            let within = block * lines + edge(bottom)..block * lines + edge(top);
            filters.extend(Filter::read(bits, within, (order, finer))?);
            top = bottom;
        }
    }
    Some(filters)
}

impl Filter {
    fn read(
        bits: &mut Bits<'_>,
        lines: Range<usize>,
        (order, finer): (usize, usize),
    ) -> Option<Option<Self>> {
        const LONGEST: usize = 20;
        if order == 0 {
            return Some(None);
        }
        let is_downward = bits.flag();
        let left_out = bits.take(1) as usize;
        let reflected = (0..order).map(|_| reflected(bits.signed(3 + finer - left_out), finer));
        let weights = weights(reflected);
        (order <= LONGEST).then_some(Some(Self {
            lines,
            is_downward,
            weights,
        }))
    }

    pub(super) fn run(&self, lines: &mut [f32]) {
        let lines = &mut lines[self.lines.clone()];
        if self.is_downward {
            lines.reverse();
        }
        for at in 0..lines.len() {
            let before = lines[..at].iter().rev().zip(&self.weights);
            let told: f32 = before.map(|(line, weight)| line * weight).sum();
            lines[at] -= told;
        }
        if self.is_downward {
            lines.reverse();
        }
    }
}

fn reflected(told: i32, finer: usize) -> f32 {
    let steps = (4 << finer) as f32;
    let half = if told < 0 { 0.5 } else { -0.5 };
    (told as f32 * FRAC_PI_2 / (steps + half)).sin()
}

// What each line is told by, out of what each step of the filter reflects.
fn weights(reflected: impl Iterator<Item = f32>) -> Vec<f32> {
    let mut weights: Vec<f32> = Vec::new();
    for reflected in reflected {
        let before = weights.clone();
        for (weight, other) in weights.iter_mut().zip(before.iter().rev()) {
            *weight += reflected * other;
        }
        weights.push(reflected);
    }
    weights
}

#[cfg(test)]
mod tests;
