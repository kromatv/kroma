use super::{Motion, Motions, Place, Vectors, stretched};
use crate::tree::Part;

impl Vectors<'_> {
    /// The vector the one a part tells for `list` is told from.
    pub(super) fn foreseen(
        &self,
        motions: &Motions,
        place: Place,
        (list, part): (usize, &Part),
    ) -> [i16; 2] {
        let wanted = (list, usize::from(part.numbers[list]));
        let is_second = part.is_second[list];
        let [near_left, near_above, far_above, far_left, corner] = place.beside();
        let left = [far_left, near_left].map(|at| self.near(motions, at));
        let from_left = self
            .first_of(&left, wanted)
            .or_else(|| self.first_stretched(&left, wanted));
        if let (false, Some(vector)) = (is_second, from_left) {
            return vector;
        }
        let above = [far_above, near_above, corner].map(|at| self.near(motions, at));
        let from_above = self.first_of(&above, wanted);
        let both = if left == [None; 2] {
            [from_above, self.first_stretched(&above, wanted)]
        } else {
            [from_left, from_above]
        };
        let nth = usize::from(is_second);
        told(both, nth).unwrap_or_else(|count| {
            let lent = (count == nth).then(|| self.lent(place, wanted));
            lent.flatten().unwrap_or_default()
        })
    }

    /// The first vector that goes to the picture wanted.
    fn first_of(&self, all: &[Option<Motion>], (list, number): (usize, usize)) -> Option<[i16; 2]> {
        let to = self.lists[list][number];
        let goes_there = |motion: &Motion, list: usize| {
            motion.is_from(list) && self.lists[list][motion.numbers[list] as usize] == to
        };
        all.iter().flatten().find_map(|motion| {
            let list = [list, 1 - list]
                .into_iter()
                .find(|list| goes_there(motion, *list))?;
            Some(motion.vectors[list])
        })
    }

    /// The first vector whatever picture it goes to, stretched to reach the one wanted.
    fn first_stretched(
        &self,
        all: &[Option<Motion>],
        (list, number): (usize, usize),
    ) -> Option<[i16; 2]> {
        let to = self.order - self.lists[list][number];
        let motion = all.iter().flatten().next()?;
        let list = if motion.is_from(list) { list } else { 1 - list };
        let was = self.order - self.lists[list][motion.numbers[list] as usize];
        Some(stretched(motion.vectors[list], was, to))
    }
}

/// The vector number `nth` of `both`, of which the same one counts once, or how many
/// there are.
fn told(both: [Option<[i16; 2]>; 2], nth: usize) -> Result<[i16; 2], usize> {
    let [first, second] = both;
    let second = second.filter(|_| first != second);
    let mut told = [first, second].into_iter().flatten();
    let count = told.clone().count();
    told.nth(nth).ok_or(count)
}
