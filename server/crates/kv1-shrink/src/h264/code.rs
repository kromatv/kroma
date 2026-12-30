//! What the flags of a slice of H.264 are foreseen by.

mod start;

use crate::code::States;
use start::START;

/// Where the states begin that a film without squares of eight has no use for.
pub(crate) const DEEP: usize = 277;

/// The states a slice begins with whose levels are so coarse, in one of the ways there are:
/// the first is that of the slices drawn from nothing.
pub(crate) fn states(way: usize, coarseness: i32) -> States {
    let coarseness = coarseness.clamp(0, 51);
    States::of(
        START[way]
            .as_chunks()
            .0
            .iter()
            .map(|[slope, begins]| ((i32::from(*slope) * coarseness) >> 4) + i32::from(*begins)),
    )
}
