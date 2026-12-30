//! What a square still has once its levels were made coarser.

use super::block::{Block, CHROMA, CHROMA_EVENS, EVENS, Face};
use super::levels::{Levels, Which};
use crate::coarser::{COARSEST, Step, step};

/// Makes levels of the chroma fit the step they come to have.
pub(crate) struct Chroma {
    /// How much coarser the levels of the luma become, and how much coarser than those
    /// the ones of each plane of the chroma are in the film.
    pub(crate) more: i32,
    pub(crate) shifts: [i32; 2],
}

/// How coarse the levels of the chroma are where those of the luma are `coarseness` and
/// `shift` is added.
fn of_chroma(coarseness: i32) -> i32 {
    const FROM: i32 = 30;
    const FURTHER: [i32; 22] = [
        29, 30, 31, 32, 32, 33, 34, 34, 35, 35, 36, 36, 37, 37, 37, 38, 38, 38, 39, 39, 39, 39,
    ];
    let coarseness = coarseness.clamp(0, COARSEST);
    match coarseness {
        FROM.. => FURTHER[(coarseness - FROM) as usize],
        _ => coarseness,
    }
}

impl Chroma {
    /// Makes the levels of the chroma of a square, which come to be `aim` coarse, fit that
    /// where it is another step than in the film: elsewhere they stay as they are.
    pub(crate) fn fit(&self, (block, aim): (&mut Block, i32), levels: &mut Levels) {
        if block.held >> 4 == 0 || block.coarseness + self.more == aim {
            return;
        }
        for (plane, shift) in self.shifts.into_iter().enumerate() {
            let was = of_chroma(block.coarseness + shift);
            let is = of_chroma(aim + shift - self.more);
            if was != is {
                let by = Step::new([was, is].map(step));
                coarsen((block, plane), levels, |level| by.of(level));
            }
        }
    }
}

/// Makes the levels of a plane of the chroma others.
pub(crate) fn coarsen(
    (block, plane): (&mut Block, usize),
    levels: &mut Levels,
    by: impl Fn(i16) -> i16,
) {
    let each = CHROMA + 4 * plane;
    for nth in std::iter::once(CHROMA_EVENS + plane).chain(each..each + 4) {
        block.levels[nth] = levels.coarsen(block.levels[nth], &by);
    }
}

/// Says of a square what is left of its levels.
pub(crate) fn settle(block: &mut Block) {
    let has = |which: &[Which]| which.iter().any(|which| !which.is_none());
    let mut held = 0;
    for (quarter, which) in block.levels[..EVENS].as_chunks::<4>().0.iter().enumerate() {
        held |= u8::from(has(which)) << quarter;
    }
    if matches!(block.face, Face::Whole(_)) && held != 0 {
        held = 15;
    }
    if has(&block.levels[CHROMA..]) {
        held |= 2 << 4;
    } else if has(&block.levels[CHROMA_EVENS..CHROMA]) {
        held |= 1 << 4;
    }
    block.held = held;
}

#[cfg(test)]
mod tests;
