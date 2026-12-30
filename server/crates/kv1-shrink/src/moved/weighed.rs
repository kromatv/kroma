use super::FINE;
use crate::lanes::{Eight, Four};
use crate::sets::Weight;

/// Two samples of [`FINE`] bits, each times its weight, become one.
pub(super) struct Weighed {
    by: Eight,
    more: Four,
    without: i32,
}

impl Weighed {
    /// The first alone.
    pub(super) fn one(weight: Weight, depth: i32) -> Self {
        let without = weight.parts + FINE - depth;
        let more = ((weight.more << (depth - 8)) << without) + (1 << (without - 1));
        Self {
            by: Eight::all(weight.by as i16).woven(Eight::all(0))[0],
            more: Four::all(more),
            without,
        }
    }

    pub(super) fn two((one, other): (Weight, Weight), depth: i32) -> Self {
        let without = one.parts + FINE - depth;
        let more = (one.more + other.more) << (depth - 8);
        Self {
            by: Eight::all(one.by as i16).woven(Eight::all(other.by as i16))[0],
            more: Four::all((more + 1) << without),
            without: without + 1,
        }
    }

    #[inline(always)]
    pub(super) fn of(&self, one: Eight, other: Eight) -> Eight {
        let [first, last] = one.woven(other).map(|both| both.sums(self.by));
        first
            .plus(self.more)
            .without(last.plus(self.more), self.without)
    }
}
