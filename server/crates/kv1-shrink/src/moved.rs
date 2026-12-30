//! The luma of blocks drawn from other pictures, to the last bit.

mod filter;
mod weighed;

use crate::lanes::Eight;
use crate::plane::Plane;
use crate::sets::Weight;
use filter::{Between, Strip, Way};
use weighed::Weighed;

/// How many bits a sample has while it is worked on.
const FINE: i32 = 14;

/// Part of a plane.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Rect {
    pub(crate) at: [usize; 2],
    pub(crate) size: [usize; 2],
}

/// A plane a part is drawn from, how far away, and how much it weighs.
#[derive(Clone, Copy)]
pub(crate) struct From<'a> {
    pub(crate) plane: &'a Plane,
    pub(crate) vector: [i16; 2],
    pub(crate) weight: Option<Weight>,
}

/// Draws parts of pictures from others.
#[derive(Default)]
pub(crate) struct Mover {
    /// What each of two pictures gives of eight columns.
    strips: [Strip; 2],
    between: Between,
}

/// How samples of [`FINE`] bits become those of a picture.
enum End {
    /// One is rounded.
    One {
        half: Eight,
        without: i32,
    },
    /// Two are put together evenly.
    Two {
        half: Eight,
        without: i32,
    },
    Weighed(Weighed),
}

/// Holds samples of `depth` bits within what there is.
#[inline(always)]
fn held(samples: Eight, most: Eight) -> Eight {
    samples.least(most).most(Eight::all(0))
}

impl Mover {
    /// Draws `part` of a plane whose samples have `depth` bits from one picture or two.
    pub(crate) fn draw(
        &mut self,
        (to, part): (&mut Plane, Rect),
        from: [Option<From>; 2],
        depth: i32,
    ) {
        let mut from = from.into_iter().flatten();
        let Some(one) = from.next() else {
            return;
        };
        let other = from.next();
        let first = Way::new(&one, part, depth);
        if other.is_none() && one.weight.is_none() && first.is_whole() {
            return copy(&first, (to, part));
        }
        let second = other.map(|other| Way::new(&other, part, depth));
        let end = End::of(one.weight, other.map(|other| other.weight), depth);
        let most = Eight::all((1 << depth) - 1);
        let high = part.size[1];
        for column in (0..part.size[0]).step_by(8) {
            first.strip(column, high, (&mut self.strips[0], &mut self.between));
            if let Some(second) = &second {
                second.strip(column, high, (&mut self.strips[1], &mut self.between));
            }
            let begins = to.at([part.at[0] + column, part.at[1]]);
            let rows = to.each[begins..].chunks_exact_mut(to.stride);
            end.put(&self.strips, rows.take(high), most);
        }
    }
}

/// Draws a part that moves by whole samples from one picture.
fn copy(from: &Way, (to, part): (&mut Plane, Rect)) {
    let [wide, high] = part.size;
    let begins = to.at(part.at);
    let rows = to.each[begins..].chunks_exact_mut(to.stride);
    for (to, from) in rows.zip(from.rows(0)).take(high) {
        to[..wide].copy_from_slice(&from[..wide]);
    }
}

impl End {
    fn of(one: Option<Weight>, other: Option<Option<Weight>>, depth: i32) -> Self {
        let more = FINE - depth;
        match (one, other) {
            (None, None) => Self::One {
                half: Eight::all(1 << (more - 1)),
                without: more,
            },
            (Some(one), None) => Self::Weighed(Weighed::one(one, depth)),
            (Some(one), Some(Some(other))) => Self::Weighed(Weighed::two((one, other), depth)),
            _ => Self::Two {
                half: Eight::all(1 << more),
                without: more + 1,
            },
        }
    }

    /// Puts eight columns into the first eight samples of each of `rows`.
    #[inline(always)]
    fn put<'a>(
        &self,
        [first, second]: &[Strip; 2],
        rows: impl Iterator<Item = &'a mut [i16]>,
        most: Eight,
    ) {
        let both = first.rows.iter().zip(&second.rows);
        let all = rows.zip(both);
        match self {
            Self::One { half, without } => {
                for (row, (one, _)) in all {
                    let whole = one.plus(*half).lowered(*without);
                    held(whole, most).put(row, 0);
                }
            }
            Self::Two { half, without } => {
                for (row, (one, other)) in all {
                    let sum = one.plus_held(*other).plus_held(*half);
                    held(sum.lowered(*without), most).put(row, 0);
                }
            }
            Self::Weighed(weighed) => {
                for (row, (one, other)) in all {
                    held(weighed.of(*one, *other), most).put(row, 0);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests;
