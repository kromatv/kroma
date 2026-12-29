use std::ops::Range;

use crate::bits::Bits;

/// How many lines a step has.
pub(super) const STEP: usize = 12;
/// The most bands there are of them.
pub(super) const MOST: usize = 18;

/// Lines in steps of twelve, of which some go with the ones before them.
#[derive(Default)]
pub(super) struct Bands {
    goes_on: [bool; MOST],
    sizes: [usize; MOST],
    count: usize,
}

impl Bands {
    /// How many lines each band has.
    pub(super) fn sizes(&self) -> &[usize] {
        &self.sizes[..self.count]
    }

    /// Makes bands of `steps`, or `None` where there can be none. Where
    /// `is_told` is not set they are the `usual` ones, or those of before.
    pub(super) fn read(
        &mut self,
        bits: &mut Bits<'_>,
        steps: Range<usize>,
        (is_told, usual): (bool, Option<&[u8]>),
    ) -> Option<()> {
        let goes_on = self.goes_on.get_mut(1..steps.len())?.iter_mut();
        if is_told {
            goes_on.for_each(|goes_on| *goes_on = bits.flag());
        } else if let Some(usual) = usual {
            let usual = usual.iter().skip(steps.start + 1);
            let usual = usual.chain(std::iter::repeat(&0));
            for (goes_on, usual) in goes_on.zip(usual) {
                *goes_on = *usual != 0;
            }
        }
        self.join(steps.len());
        Some(())
    }

    fn join(&mut self, steps: usize) {
        self.count = 0;
        for goes_on in &self.goes_on[..steps] {
            if !goes_on {
                self.sizes[self.count] = 0;
                self.count += 1;
            }
            self.sizes[self.count - 1] += STEP;
        }
    }
}

#[cfg(test)]
mod tests;
