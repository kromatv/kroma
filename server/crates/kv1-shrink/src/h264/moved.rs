//! The luma of blocks drawn from other pictures, to the last bit.

mod filter;

use crate::lanes::Eight;
use crate::moved::{From, Rect};
use crate::plane::{Plane, RowsMut};
use crate::sets::Weight;
use filter::{HIGHEST, Way};

/// Eight columns of a part.
type Strip = [Eight; HIGHEST];

/// Draws parts of pictures from others.
#[derive(Default)]
pub(crate) struct Mover {
    between: filter::Between,
}

/// How what one picture gives, or two, becomes samples.
#[derive(Clone, Copy)]
enum End {
    One,
    Two,
    Weighed(Weighed),
}

/// `by` of `1 << bits` of each, and what is added to it.
#[derive(Clone, Copy)]
struct Weighed {
    by: [Eight; 2],
    half: Eight,
    more: Eight,
    bits: i32,
}

/// The largest sample there is.
const MOST: i16 = 255;

fn held(samples: Eight) -> Eight {
    samples.least(Eight::all(MOST)).most(Eight::all(0))
}

impl Mover {
    /// Draws `part` of some planes as large as each other from those of one picture or two.
    pub(crate) fn draw(&mut self, (to, part): (&mut [Plane], Rect), from: [Option<From>; 2]) {
        let mut from = from.into_iter().flatten();
        let Some(one) = from.next() else {
            return;
        };
        let other = from.next();
        let end = End::of(one.weight, other.map(|other| other.weight));
        let first = Way::new(&one, part);
        let second = other.map(|other| (Way::new(&other, part), other.planes));
        for (nth, to) in to.iter_mut().enumerate() {
            let first = first.of(&one.planes[nth]);
            let second = second.map(|(second, planes)| second.of(&planes[nth]));
            self.plane((to, part), (first, second), &end);
        }
    }

    #[inline(always)]
    fn plane(
        &mut self,
        (to, part): (&mut Plane, Rect),
        (first, second): (Way, Option<Way>),
        end: &End,
    ) {
        let [wide, high] = part.size;
        let mut strips = [[Eight::all(0); HIGHEST]; 2];
        for column in (0..wide).step_by(8) {
            first.strip(column, &mut strips[0][..high], &mut self.between);
            if let Some(second) = &second {
                second.strip(column, &mut strips[1][..high], &mut self.between);
            }
            let begins = to.at([part.at[0] + column, part.at[1]]);
            let rows = RowsMut::new(&mut to.each, (begins, to.stride), high);
            end.put(&strips, rows);
        }
    }
}

impl End {
    fn of(one: Option<Weight>, other: Option<Option<Weight>>) -> Self {
        match (one, other) {
            (None, None) => Self::One,
            (Some(one), None) => Self::Weighed(Weighed::one(one)),
            (Some(one), Some(Some(other))) => Self::Weighed(Weighed::two([one, other])),
            _ => Self::Two,
        }
    }

    #[inline(always)]
    fn put(&self, [first, second]: &[Strip; 2], rows: RowsMut<8>) {
        let all = rows.zip(first.iter().zip(second));
        match self {
            Self::One => all.for_each(|(to, (one, _))| *to = one.each()),
            Self::Two => all.for_each(|(to, (one, other))| *to = one.middle(*other).each()),
            Self::Weighed(weighed) => {
                all.for_each(|(to, (one, other))| *to = weighed.of(*one, *other).each());
            }
        }
    }
}

impl Weighed {
    fn one(weight: Weight) -> Self {
        let half = if weight.parts > 0 {
            1 << (weight.parts - 1)
        } else {
            0
        };
        Self {
            by: [weight.by, 0].map(|by| Eight::all(by as i16)),
            half: Eight::all(half),
            more: Eight::all(weight.more as i16),
            bits: weight.parts,
        }
    }

    fn two(both: [Weight; 2]) -> Self {
        let parts = both[0].parts;
        Self {
            by: both.map(|weight| Eight::all(weight.by as i16)),
            half: Eight::all(1 << parts),
            more: Eight::all(((both[0].more + both[1].more + 1) >> 1) as i16),
            bits: parts + 1,
        }
    }

    #[inline(always)]
    fn of(&self, one: Eight, other: Eight) -> Eight {
        let both = one.times(self.by[0]).plus(other.times(self.by[1]));
        held(both.plus(self.half).lowered(self.bits).plus(self.more))
    }
}

#[cfg(test)]
mod tests;
