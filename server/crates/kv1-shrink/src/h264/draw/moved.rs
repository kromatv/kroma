//! The parts of a square that are drawn from other pictures.

use super::Draw;
use crate::h264::block::{Part, begin};
use crate::h264::vectors::{Motion, Motions};
use crate::moved::{From, Rect};

/// How the parts of a square move, from its first on.
#[derive(Clone, Copy)]
struct Square<'a> {
    motions: &'a Motions,
    begins: usize,
}

const fn part(at: [usize; 2], size: [usize; 2]) -> Part {
    Part { at, size }
}

/// The ways a square is cut in one or two, from the one with the largest parts on.
const HALVES: [&[Part]; 3] = [
    &[Part::WHOLE],
    &[part([0, 0], [4, 2]), part([0, 2], [4, 2])],
    &[part([0, 0], [2, 4]), part([2, 0], [2, 4])],
];

impl Square<'_> {
    fn at(&self, [across, down]: [usize; 2]) -> &Motion {
        let at = self.begins + down * self.motions.stride() + across;
        self.motions.at(at)
    }

    /// Whether all of a part moves alike.
    fn is_even(&self, part: &Part) -> bool {
        let first = self.at(part.at);
        let [wide, high] = part.size;
        (0..wide * high).all(|nth| {
            let at = [part.at[0] + nth % wide, part.at[1] + nth / wide];
            self.at(at) == first
        })
    }

    /// The fewest parts it can be cut into each of which moves alike.
    fn parts(&self) -> impl Iterator<Item = (Part, Motion)> {
        let mut parts = [None; 16];
        let whole = |parts: &&[Part]| parts.iter().all(|part| self.is_even(part));
        if let Some(halves) = HALVES.into_iter().find(whole) {
            let halves = halves.iter().zip(&mut parts);
            halves.for_each(|(part, to)| *to = Some(*part));
        } else {
            let quarters = parts.as_chunks_mut::<4>().0;
            for (nth, parts) in quarters.iter_mut().enumerate() {
                self.quarter(begin(nth), parts);
            }
        }
        let parts = parts.into_iter().flatten();
        parts.map(|part| (part, *self.at(part.at)))
    }

    fn quarter(&self, at: [usize; 2], parts: &mut [Option<Part>; 4]) {
        let all = part(at, [2, 2]);
        if self.is_even(&all) {
            parts[0] = Some(all);
            return;
        }
        for (nth, to) in parts.iter_mut().enumerate() {
            *to = Some(part([at[0] + nth % 2, at[1] + nth / 2], [1, 1]));
        }
    }
}

impl Draw<'_> {
    /// Draws the square number `address`, which begins at `at`, from other pictures.
    /// Answers whether all of it moves alike.
    pub(super) fn moved(&mut self, at: [usize; 2], address: usize) -> bool {
        let motions = &self.kept.motions;
        let begins = motions.begins(address);
        let mut count = 0;
        for (part, motion) in (Square { motions, begins }).parts() {
            count += 1;
            let place = Rect {
                at: [0, 1].map(|side| at[side] + 4 * part.at[side]),
                size: part.size.map(|size| 4 * size),
            };
            let weights = self.weights.of(&motion);
            for (nth, to) in self.kept.both.iter_mut().enumerate() {
                let from = [0, 1].map(|list| {
                    motion.is_from(list).then(|| From {
                        plane: &self.others[list][motion.numbers[list] as usize].both[nth],
                        vector: motion.vectors[list],
                        weight: weights.map(|weights| weights[list]),
                    })
                });
                self.table.mover.draw((to, place), from);
            }
        }
        count == 1
    }
}
