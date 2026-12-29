use std::f64::consts::FRAC_PI_2;
use std::sync::LazyLock;

use crate::transform::Cosine;

/// How many samples of a block the one before goes on into.
const OVERLAP: usize = 120;

/// How loud a block is in its first samples. The square of it and that of the end
/// of the block before are one in all.
pub(in crate::opus) static RISE: LazyLock<[f32; OVERLAP]> = LazyLock::new(|| {
    std::array::from_fn(|at| {
        let sine = (FRAC_PI_2 * (at as f64 + 0.5) / OVERLAP as f64).sin();
        (FRAC_PI_2 * sine * sine).sin() as f32
    })
});

/// What makes lines into samples, for each length of a block.
pub(super) struct Waves {
    /// From the shortest block to one eight times as long.
    cosines: [Cosine; 4],
    lines: Vec<f32>,
    turned: Vec<f32>,
}

/// The end of the last block of a channel, which goes on into the next.
pub(super) type Tail = [f32; OVERLAP];

impl Waves {
    pub(super) fn new() -> Self {
        Self {
            cosines: std::array::from_fn(|size| Cosine::new(OVERLAP << size)),
            lines: Vec::new(),
            turned: Vec::new(),
        }
    }

    /// The samples of `lines`, in which `blocks` blocks are side by side.
    pub(super) fn play(
        &mut self,
        (lines, blocks): (&[f32], usize),
        tail: &mut Tail,
        samples: &mut [f32],
    ) {
        let each = lines.len() / blocks;
        let cosine = &mut self.cosines[(each / OVERLAP).ilog2() as usize];
        self.turned.resize(each, 0.0);
        for (block, samples) in samples.chunks_exact_mut(each).enumerate() {
            self.lines.clear();
            self.lines
                .extend(lines[block..].iter().step_by(blocks).copied());
            cosine.turn(&self.lines, &mut self.turned);
            unfold(&self.turned, &RISE, (tail, samples));
        }
    }
}

// A block is twice as long as it has lines, each half of it held folded.
fn unfold(turned: &[f32], window: &[f32; OVERLAP], (tail, samples): (&mut Tail, &mut [f32])) {
    const HALF: usize = OVERLAP / 2;
    let (end, rest) = turned.split_at(HALF);
    let (middle, start) = rest.split_at(rest.len() - HALF);
    let (rising, flat) = samples.split_at_mut(OVERLAP);
    for (at, line) in start.iter().enumerate() {
        let line = 0.5 * line;
        rising[at] = tail[at] + window[at] * line;
        rising[OVERLAP - 1 - at] = tail[OVERLAP - 1 - at] - window[OVERLAP - 1 - at] * line;
    }
    let middle = middle.iter().rev();
    flat.iter_mut()
        .zip(middle)
        .for_each(|(sample, line)| *sample = -0.5 * line);
    for (at, line) in end.iter().rev().enumerate() {
        let line = -0.5 * line;
        tail[at] = window[OVERLAP - 1 - at] * line;
        tail[OVERLAP - 1 - at] = window[at] * line;
    }
}

#[cfg(test)]
mod tests;
