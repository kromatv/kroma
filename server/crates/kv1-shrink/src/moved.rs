//! Blocks drawn from other pictures, to the last bit.

mod chroma;
mod filter;
mod luma;
mod source;
mod weighed;

use crate::lanes::Eight;
use crate::plane::{Plane, RowsMut};
use crate::sets::Weight;
pub(crate) use chroma::Chroma;
pub(crate) use filter::Filter;
use filter::{Between, Strip, Way};
pub(crate) use luma::Luma;
pub(crate) use source::Source;
use weighed::Weighed;

/// How many bits a sample has while it is worked on.
const FINE: i32 = 14;

/// Part of a plane.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Rect {
    pub(crate) at: [usize; 2],
    pub(crate) size: [usize; 2],
}

impl Rect {
    /// The same part of a plane of the chroma, of which there is half across and down.
    pub(crate) fn halved(self) -> Self {
        Self {
            at: self.at.map(|at| at / 2),
            size: self.size.map(|size| size / 2),
        }
    }
}

/// The planes a part is drawn from, how far away, and how much they weigh.
#[derive(Clone, Copy)]
pub(crate) struct From<'a> {
    pub(crate) planes: &'a [Plane],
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
    /// Draws `part` of some planes as large as each other, whose samples have `depth` bits,
    /// from those of one picture or two.
    pub(crate) fn draw<F: Filter>(
        &mut self,
        (to, part): (&mut [Plane], Rect),
        from: [Option<From>; 2],
        depth: i32,
    ) {
        let mut from = from.into_iter().flatten();
        let Some(one) = from.next() else {
            return;
        };
        let other = from.next();
        let first = Way::new::<F>(&one, part, depth);
        if other.is_none() && one.weight.is_none() && first.is_whole() {
            for (to, plane) in to.iter_mut().zip(one.planes) {
                copy(&first.of(plane), (to, part));
            }
            return;
        }
        let second = other.map(|other| (Way::new::<F>(&other, part, depth), other.planes));
        let end = End::of(one.weight, other.map(|other| other.weight), depth);
        for (nth, to) in to.iter_mut().enumerate() {
            let first = first.of(&one.planes[nth]);
            let second = second.map(|(second, planes)| second.of(&planes[nth]));
            self.plane::<F>((to, part), (&first, second.as_ref()), &end);
        }
    }

    #[inline(always)]
    fn plane<F: Filter>(
        &mut self,
        (to, part): (&mut Plane, Rect),
        (first, second): (&Way, Option<&Way>),
        end: &End,
    ) {
        let high = part.size[1];
        for column in (0..part.size[0]).step_by(8) {
            first.strip::<F>((column, high), (&mut self.strips[0], &mut self.between));
            if let Some(second) = second {
                second.strip::<F>((column, high), (&mut self.strips[1], &mut self.between));
            }
            let begins = to.at([part.at[0] + column, part.at[1]]);
            let rows = RowsMut::new(&mut to.each, (begins, to.stride), high);
            end.put(&self.strips, rows, first.most());
        }
    }
}

/// Draws a part that moves by whole samples from one picture.
fn copy(from: &Way, (to, part): (&mut Plane, Rect)) {
    let [wide, high] = part.size;
    for column in (0..wide).step_by(8) {
        let begins = to.at([part.at[0] + column, part.at[1]]);
        let rows = RowsMut::<8>::new(&mut to.each, (begins, to.stride), high);
        rows.zip(from.rows(0, (column, high)))
            .for_each(|(to, from)| *to = *from);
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
    fn put(&self, [first, second]: &[Strip; 2], rows: RowsMut<8>, most: Eight) {
        let both = first.rows.iter().zip(&second.rows);
        let all = rows.zip(both);
        match self {
            Self::One { half, without } => {
                for (row, (one, _)) in all {
                    let whole = one.plus(*half).lowered(*without);
                    *row = held(whole, most).each();
                }
            }
            Self::Two { half, without } => {
                for (row, (one, other)) in all {
                    let sum = one.plus_held(*other).plus_held(*half);
                    *row = held(sum.lowered(*without), most).each();
                }
            }
            Self::Weighed(weighed) => {
                for (row, (one, other)) in all {
                    *row = held(weighed.of(*one, *other), most).each();
                }
            }
        }
    }
}

#[cfg(test)]
mod tests;
