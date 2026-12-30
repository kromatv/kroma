//! Where each part of a picture comes from: the vectors it takes from those round it,
//! and those that are told.

mod foreseen;
mod motion;
mod taken;

pub(crate) use motion::{Motion, Motions};

use crate::sets::{Drawn, Kind};
use crate::tree::{Around, Block, Part};

/// What the vectors of a tree are found by.
pub(crate) struct Vectors<'a> {
    pub(crate) drawn: &'a Drawn,
    pub(crate) kind: Kind,
    /// The size of the blocks that borrow vectors together, and that of a tree, as
    /// exponents.
    pub(crate) sizes: [u32; 2],
    /// How many samples of the luma a picture has across and down.
    pub(crate) picture: [i32; 2],
    /// The place of the picture among those shown, and of those in each list.
    pub(crate) order: i32,
    pub(crate) lists: &'a [Vec<i32>; 2],
    /// Whether every one of them is shown before it.
    pub(crate) is_forward: bool,
    pub(crate) lender: Option<&'a Motions>,
    pub(crate) around: Around,
    /// Which tree it is, and whether all of the picture is one slice.
    pub(crate) tree: [i32; 2],
    pub(crate) is_one_slice: bool,
}

/// A rectangle of the luma.
#[derive(Clone, Copy, Debug)]
struct Place {
    at: [i32; 2],
    size: [i32; 2],
}

impl Place {
    fn of(part: &Part) -> Self {
        Self {
            at: part.at.map(i32::from),
            size: part.size.map(i32::from),
        }
    }

    /// The samples beside its corners: at the left of the lowest row, above the last
    /// column, then further along each, and beside the first of both.
    fn beside(&self) -> [[i32; 2]; 5] {
        let [across, down] = self.at;
        let [wide, high] = self.size;
        [
            [across - 1, down + high - 1],
            [across + wide - 1, down - 1],
            [across + wide, down - 1],
            [across - 1, down + high],
            [across - 1, down - 1],
        ]
    }
}

impl Vectors<'_> {
    /// Goes on with the tree at `at`, which has so many `around` it.
    pub(crate) fn go_to(&mut self, (at, around): ([usize; 2], Around)) {
        self.around = around;
        self.tree = at.map(|at| at as i32);
    }

    /// Where the part number `nth` of `block` comes from.
    pub(crate) fn of(
        &self,
        motions: &Motions,
        block: &Block,
        (nth, part): (usize, &Part),
    ) -> Motion {
        if let Some(number) = part.taken {
            return self.taken(motions, block, (nth, part, usize::from(number)));
        }
        let place = Place::of(part);
        let mut motion = Motion {
            lists: part.lists,
            ..Motion::default()
        };
        for list in 0..2 {
            if !motion.is_from(list) {
                continue;
            }
            motion.numbers[list] = part.numbers[list] as i8;
            let from = self.foreseen(motions, place, (list, part));
            motion.vectors[list] =
                [0, 1].map(|side| from[side].wrapping_add(part.more[list][side]));
        }
        motion
    }

    /// The motion at a place that was read before and belongs to the same slice.
    #[inline(always)]
    fn near(&self, motions: &Motions, at: [i32; 2]) -> Option<Motion> {
        let motion = motions.at(at)?;
        (self.is_one_slice || self.is_of_slice(at)).then_some(motion)
    }

    fn is_of_slice(&self, at: [i32; 2]) -> bool {
        let tree = at.map(|at| at >> self.sizes[1]);
        match [tree[0] - self.tree[0], tree[1] - self.tree[1]] {
            [0, 0] => true,
            [-1, 0] => self.around.left,
            [0, -1] => self.around.above,
            [1, -1] => self.around.above_right,
            [-1, -1] => self.around.above_left,
            _ => false,
        }
    }

    /// The vector another picture has at `place`, stretched to reach the picture
    /// `number` of `list`.
    fn lent(&self, place: Place, (list, number): (usize, usize)) -> Option<[i16; 2]> {
        let lender = self.lender?;
        let after = [0, 1].map(|side| place.at[side] + place.size[side]);
        let is_near = after[1] >> self.sizes[1] == place.at[1] >> self.sizes[1];
        let is_inside = after[0] < self.picture[0] && after[1] < self.picture[1];
        let after = (is_near && is_inside).then_some(after);
        let middle = [0, 1].map(|side| place.at[side] + place.size[side] / 2);
        let mut places = after.into_iter().chain([middle]);
        let motion = places.find_map(|at| lender.at(at.map(|at| at & !15)))?;
        let from = match motion.lists {
            1 => 0,
            2 => 1,
            _ if self.is_forward => list,
            _ => self.drawn.lender.map_or(0, |(list, _)| 1 - list),
        };
        let was = lender.order - lender.lists[from][motion.numbers[from] as usize];
        Some(stretched(
            motion.vectors[from],
            was,
            self.order - self.lists[list][number],
        ))
    }
}

/// `vector`, which reaches `was` pictures away, made to reach `to` pictures away.
fn stretched(vector: [i16; 2], was: i32, to: i32) -> [i16; 2] {
    if was == to || was == 0 {
        return vector;
    }
    let (was, to) = (was.clamp(-128, 127), to.clamp(-128, 127));
    let one = (0x4000 + (was / 2).abs()) / was;
    let by = ((to * one + 32) >> 6).clamp(-4096, 4095);
    vector.map(|side| {
        let side = by * i32::from(side);
        let near = (side + 127 + i32::from(side < 0)) >> 8;
        near.clamp(i32::from(i16::MIN), i32::from(i16::MAX)) as i16
    })
}

#[cfg(test)]
mod tests;
