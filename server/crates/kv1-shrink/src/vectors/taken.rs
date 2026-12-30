use super::{Motion, Motions, Place, Vectors};
use crate::sets::Kind;
use crate::tree::{Block, Cut, Part};

/// How many candidates of the parts beside one there are at most.
const BESIDE: usize = 4;
const BOTH: u8 = 3;
/// A part this wide and high together is drawn from one picture alone.
const SMALLEST: i32 = 8 + 4;

/// A part that takes the vectors of another.
struct Taker {
    place: Place,
    /// Whether the part at its left, or the one above, is of its own block, so that
    /// both would better be one.
    is_after: [bool; 2],
}

/// The candidates found so far, those of the parts at the left and above apart.
#[derive(Default)]
struct Found {
    each: [Motion; 6],
    count: usize,
    known: [Option<Motion>; 2],
}

impl Taker {
    fn new(block: &Block, (nth, part): (usize, &Part), together: u32) -> Self {
        if together > 2 && block.square.size == 3 {
            return Self {
                place: Place {
                    at: block.square.at.map(i32::from),
                    size: [8; 2],
                },
                is_after: [false; 2],
            };
        }
        let is_across = block.cut.is_across();
        let is_down = matches!(block.cut, Cut::Down | Cut::Left | Cut::Right);
        Self {
            place: Place::of(part),
            is_after: [nth == 1 && is_down, nth == 1 && is_across],
        }
    }
}

impl Found {
    #[inline(always)]
    fn add(&mut self, motion: Motion) {
        self.each[self.count] = motion;
        self.count += 1;
    }
}

impl Vectors<'_> {
    /// The motion the part `nth` of `block` takes, which is candidate `number`.
    pub(super) fn taken(
        &self,
        motions: &Motions,
        block: &Block,
        (nth, part, number): (usize, &Part, usize),
    ) -> Motion {
        let taker = Taker::new(block, (nth, part), self.sizes[0]);
        let mut motion = self.candidate(motions, &taker, number);
        if motion.lists == BOTH && i32::from(part.size[0]) + i32::from(part.size[1]) == SMALLEST {
            motion.lists = 1;
            motion.vectors[1] = [0; 2];
            motion.numbers[1] = 0;
        }
        motion
    }

    fn candidate(&self, motions: &Motions, taker: &Taker, number: usize) -> Motion {
        let mut found = Found::default();
        self.add_beside(motions, taker, (&mut found, number));
        if found.count <= number && found.count < self.drawn.lenders {
            self.add_lent(taker, &mut found);
        }
        if found.count <= number && self.kind == Kind::Both {
            self.add_mixed(&mut found);
        }
        if found.count > number {
            found.each[number]
        } else {
            self.still(number - found.count)
        }
    }

    /// Adds what the parts beside one move by, up to the candidate `number`.
    #[inline(always)]
    fn add_beside(&self, motions: &Motions, taker: &Taker, (found, number): (&mut Found, usize)) {
        let most = BESIDE.min(number + 1);
        for (nth, at) in taker.place.beside().into_iter().enumerate() {
            if found.count == most {
                return;
            }
            if let Some(motion) = self.beside(motions, taker, (nth, at, &mut found.known)) {
                found.add(motion);
            }
        }
    }

    /// What the part beside the place number `nth` moves by, unless one before it was
    /// the same.
    #[inline(always)]
    fn beside(
        &self,
        motions: &Motions,
        taker: &Taker,
        (nth, at, known): (usize, [i32; 2], &mut [Option<Motion>; 2]),
    ) -> Option<Motion> {
        let together = |at: [i32; 2]| at.map(|at| at >> self.sizes[0]);
        let is_hidden = nth < 2 && taker.is_after[nth] || together(at) == together(taker.place.at);
        let motion = self.near(motions, at).filter(|_| !is_hidden);
        let is_new = match nth {
            0 => true,
            1 | 3 => motion != known[0],
            2 => motion != known[1],
            _ => !known.contains(&motion),
        };
        if nth < 2 {
            known[nth] = motion;
        }
        motion.filter(|_| is_new)
    }

    fn add_lent(&self, taker: &Taker, found: &mut Found) {
        let lists = if self.kind == Kind::Both { 2 } else { 1 };
        let mut motion = Motion::default();
        for list in 0..lists {
            if let Some(vector) = self.lent(taker.place, (list, 0)) {
                motion.vectors[list] = vector;
                motion.lists |= 1 << list;
            }
        }
        if motion.lists > 0 {
            found.add(motion);
        }
    }

    /// Adds the first vector of one candidate together with the second of another.
    fn add_mixed(&self, found: &mut Found) {
        const PAIRS: [[usize; 2]; 12] = [
            [0, 1],
            [1, 0],
            [0, 2],
            [2, 0],
            [1, 2],
            [2, 1],
            [0, 3],
            [3, 0],
            [1, 3],
            [3, 1],
            [2, 3],
            [3, 2],
        ];
        let count = found.count;
        if count < 2 {
            return;
        }
        for pair in PAIRS.iter().take(count * (count - 1)) {
            if found.count >= self.drawn.lenders {
                return;
            }
            let [first, second] = pair.map(|nth| found.each[nth]);
            if let Some(motion) = self.mixed(first, second) {
                found.add(motion);
            }
        }
    }

    fn mixed(&self, first: Motion, second: Motion) -> Option<Motion> {
        if !first.is_from(0) || !second.is_from(1) {
            return None;
        }
        let numbers = [first.numbers[0], second.numbers[1]];
        let vectors = [first.vectors[0], second.vectors[1]];
        let [from, to] = [0, 1].map(|list| self.lists[list][numbers[list] as usize]);
        (from != to || vectors[0] != vectors[1]).then_some(Motion {
            vectors,
            numbers,
            lists: BOTH,
            ..Motion::default()
        })
    }

    /// The candidate `nth` of those that do not move.
    fn still(&self, nth: usize) -> Motion {
        let is_both = self.kind == Kind::Both;
        let counts = self.drawn.counts;
        let most = if is_both {
            counts[0].min(counts[1])
        } else {
            counts[0]
        };
        let number = if nth < most { nth as i8 } else { 0 };
        Motion {
            numbers: [number, if is_both { number } else { 0 }],
            lists: if is_both { BOTH } else { 1 },
            ..Motion::default()
        }
    }
}
