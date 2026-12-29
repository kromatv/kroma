use super::channel::{COUNT, Channel};
use crate::bits::Bits;

/// Where a pair of channels was coded as what they have in common and what they
/// have not.
#[derive(Default)]
pub(super) struct Sides {
    is_apart: [bool; 4],
    count: usize,
}

impl Sides {
    // The lines each flag stands for.
    const EDGES: [usize; 5] = [13, 25, 37, 61, 253];

    /// Reads the flags of the lines below the first the channels share, and below
    /// the first that is made up.
    pub(super) fn read(&mut self, bits: &mut Bits<'_>, starts: (Option<usize>, Option<usize>)) {
        self.count = match starts {
            (Some(shared), _) => Self::under(shared),
            (None, Some(made)) => Self::under(made).max(3),
            (None, None) => 4,
        };
        self.is_apart[..self.count]
            .iter_mut()
            .for_each(|is_apart| *is_apart = bits.flag());
    }

    fn under(line: usize) -> usize {
        match line {
            ..=37 => 2,
            38..=61 => 3,
            _ => 4,
        }
    }

    /// Gives the two channels their own lines back.
    pub(super) fn join(&self, channels: &mut [Channel; COUNT]) {
        let [_, one, other, ..] = channels;
        let end = one.span.end.min(other.span.end);
        let edges = Self::EDGES.windows(2).zip(&self.is_apart[..self.count]);
        for (edges, _) in edges.filter(|(_, is_apart)| **is_apart) {
            let band = edges[0]..edges[1].min(end).max(edges[0]);
            let lines = one.lines[band.clone()]
                .iter_mut()
                .zip(&mut other.lines[band]);
            lines.for_each(|(one, other)| (*one, *other) = (*one + *other, *one - *other));
        }
    }
}

#[cfg(test)]
mod tests;
