use super::motion::Motion;
use super::{Place, Vectors};
use crate::h264::block::{Part, begin};

/// How long the first of two vectors is that go through a third one, of so many parts.
#[derive(Clone, Copy)]
pub(crate) struct Share(Option<i32>);

const PARTS: i32 = 256;

impl Share {
    /// For a picture at `order` between two others.
    pub(crate) fn between(order: i32, [one, other]: [i32; 2]) -> Self {
        let far = |to: i32| (to - one).clamp(-128, 127);
        let whole = far(other);
        if whole == 0 {
            return Self(None);
        }
        let part = (16384 + (whole / 2).abs()) / whole;
        let share = (far(order) * part + 32) >> 6;
        Self(Some(share.clamp(-1024, 1023)))
    }

    /// How much each of the two weighs, of 64 parts.
    pub(crate) fn weights(self) -> [i32; 2] {
        let second = self.0.map(|share| share >> 2);
        let second = second.filter(|second| (-64..=128).contains(second));
        second.map_or([32; 2], |second| [64 - second, second])
    }

    fn of(self, vector: [i16; 2]) -> [i16; 2] {
        self.0.map_or(vector, |share| {
            vector.map(|side| ((share * i32::from(side) + PARTS / 2) >> 8) as i16)
        })
    }
}

impl Vectors<'_> {
    /// Fills the quarters that move as is foreseen.
    pub(super) fn foreseen(
        &self,
        place: &mut Place,
        is_foreseen: impl Fn(usize) -> bool,
    ) -> Option<()> {
        let nearest = self.head.takes_beside.then(|| self.nearest(place));
        let lender = self.lender?;
        let stride = lender.stride();
        for quarter in (0..4).filter(|nth| is_foreseen(*nth)) {
            let begins = begin(quarter);
            for nth in 0..4 {
                let at = [begins[0] + nth % 2, begins[1] + nth / 2];
                let of = if self.film.takes_corners {
                    [quarter % 2 * 3, quarter / 2 * 3]
                } else {
                    at
                };
                let lent = lender.at(place.begins + of[1] * stride + of[0]);
                let motion = match &nearest {
                    Some(nearest) => stilled(nearest, lent),
                    None => self.between(lent, |number| lender.order_of(number))?,
                };
                let size = [1; 2];
                place.fill(Part { at, size }, motion);
            }
        }
        Some(())
    }

    /// How a square moves by those beside it.
    fn nearest(&self, place: &Place) -> Motion {
        let both = [0, 1].map(|list| place.nearest(list));
        let numbers = both.map(|(number, _)| number);
        if numbers == [-1; 2] {
            return self.motion((3, [0; 2]), [[0; 2]; 2]);
        }
        let lists = u8::from(numbers[0] >= 0) | u8::from(numbers[1] >= 0) << 1;
        let numbers = numbers.map(|number| number.max(0) as u8);
        self.motion((lists, numbers), both.map(|(_, vector)| vector))
    }

    /// Goes through the picture the way another one did that is drawn from the same.
    fn between(&self, lent: &Motion, order_of: impl Fn(i8) -> i32) -> Option<Motion> {
        let from = (0..2).find(|list| lent.is_from(*list));
        let number = match from {
            Some(list) => {
                let order = order_of(lent.from[list]);
                self.lists[0].iter().position(|of| *of == order)?
            }
            None => 0,
        };
        let vector = from.map_or([0; 2], |list| lent.vectors[list]);
        let pictures = [*self.lists[0].get(number)?, *self.lists[1].first()?];
        let first = Share::between(self.order, pictures).of(vector);
        let second = [0, 1].map(|side| first[side].wrapping_sub(vector[side]));
        Some(self.motion((3, [number as u8, 0]), [first, second]))
    }
}

/// `nearest`, which stays where it is where the picture it goes to did.
fn stilled(nearest: &Motion, lent: &Motion) -> Motion {
    let from = (0..2).find(|list| lent.is_from(*list));
    let stayed = from.is_some_and(|list| {
        let is_still = |side: i16| (-1..=1).contains(&side);
        lent.numbers[list] == 0 && lent.vectors[list].into_iter().all(is_still)
    });
    let mut motion = *nearest;
    for list in 0..2 {
        if stayed && motion.numbers[list] == 0 {
            motion.vectors[list] = [0; 2];
        }
    }
    motion
}

#[cfg(test)]
mod tests;
