//! What is read of a square of sixteen samples a side, and what is written again.

use super::levels::Which;

/// How a square is drawn.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) enum Face {
    /// From other pictures.
    #[default]
    Moved,
    /// From the samples round it, by squares of four or eight.
    Small,
    /// From the samples round it, as a whole and in the way told.
    Whole(u8),
}

/// How a square is cut into parts that move on their own.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) enum Cut {
    #[default]
    Whole,
    /// Into two that lie one above the other.
    Across,
    /// Into two that lie side by side.
    Down,
    Quarters,
}

/// Where a part lies in its square and how large it is, in squares of four samples.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Part {
    pub(crate) at: [usize; 2],
    pub(crate) size: [usize; 2],
}

/// How a square of eight samples a side moves.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) struct Quarter {
    pub(crate) cut: Cut,
    /// Which of the two lists it is drawn from, a bit for each. None where that is
    /// foreseen.
    pub(crate) lists: u8,
    /// The number of the picture in each list.
    pub(crate) numbers: [u8; 2],
}

/// How a square that is drawn from other pictures is cut into parts.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) struct Moves {
    pub(crate) cut: Cut,
    pub(crate) quarters: [Quarter; 4],
}

/// How many blocks of levels a square has: those of the luma, their evens, those of both
/// kinds of chroma, and theirs.
pub(crate) const BLOCKS: usize = 27;
/// The first of each.
pub(crate) const EVENS: usize = 16;
pub(crate) const CHROMA_EVENS: usize = 17;
pub(crate) const CHROMA: usize = 19;

#[derive(Clone, Debug, Default)]
pub(crate) struct Block {
    pub(crate) face: Face,
    pub(crate) is_skipped: bool,
    pub(crate) moves: Moves,
    /// How far the vector of each part is from the foreseen one, in each list, by the
    /// first square of four of the part.
    pub(crate) further: [[[i16; 2]; 16]; 2],
    /// Which way each square of four is drawn, where that is not the foreseen one.
    pub(crate) ways: [Option<u8>; 16],
    pub(crate) chroma_way: u8,
    /// Whether its levels are those of squares of eight.
    pub(crate) is_in_eights: bool,
    /// Which quarters hold levels, a bit for each, and what the chroma holds above them.
    pub(crate) held: u8,
    /// How coarse its levels are.
    pub(crate) coarseness: i32,
    pub(crate) levels: [Which; BLOCKS],
}

/// Where the squares of four lie, in the order their levels are told in.
pub(crate) const PLACES: [[usize; 2]; 16] = {
    let mut places = [[0; 2]; 16];
    let mut at = 0;
    while at < 16 {
        places[at] = [at & 1 | at >> 1 & 2, at >> 1 & 1 | at >> 2 & 2];
        at += 1;
    }
    places
};

/// The number of a square of four in the order they are told in.
pub(crate) fn number_of([across, down]: [usize; 2]) -> usize {
    across & 1 | (down & 1) << 1 | (across & 2) << 1 | (down & 2) << 2
}

impl Cut {
    /// The parts of a square of `side` squares of four a side whose first is at `from`.
    pub(crate) fn parts(self, from: [usize; 2], side: usize) -> impl Iterator<Item = Part> {
        let half = side / 2;
        let ([wide, high], columns, count) = match self {
            Self::Whole => ([side, side], 1, 1),
            Self::Across => ([side, half], 1, 2),
            Self::Down => ([half, side], 2, 2),
            Self::Quarters => ([half, half], 2, 4),
        };
        (0..count).map(move |nth| Part {
            at: [
                from[0] + nth % columns * wide,
                from[1] + nth / columns * high,
            ],
            size: [wide, high],
        })
    }
}

impl Part {
    /// All of a square of sixteen.
    pub(crate) const WHOLE: Self = Self {
        at: [0; 2],
        size: [4; 2],
    };

    /// Whether the square of four at `at` is in it.
    pub(crate) fn holds(&self, at: [usize; 2]) -> bool {
        let is_in = |side: usize| at[side].wrapping_sub(self.at[side]) < self.size[side];
        is_in(0) && is_in(1)
    }

    /// The number of its quarter.
    pub(crate) fn quarter(&self) -> usize {
        self.at[0] / 2 + self.at[1] / 2 * 2
    }
}

/// Where a quarter begins, in squares of four.
pub(crate) fn begin(quarter: usize) -> [usize; 2] {
    [quarter % 2 * 2, quarter / 2 * 2]
}

impl Block {
    /// Whether it is drawn from its own picture.
    pub(crate) fn is_alone(&self) -> bool {
        self.face != Face::Moved
    }

    /// Whether all of it moves as is foreseen.
    pub(crate) fn is_foreseen(&self) -> bool {
        let Moves { cut, quarters } = &self.moves;
        !self.is_alone() && *cut == Cut::Whole && quarters[0].lists == 0
    }

    /// Whether how coarse its levels are is told with it.
    pub(crate) fn tells_coarseness(&self) -> bool {
        self.held != 0 || matches!(self.face, Face::Whole(_))
    }
}

impl Moves {
    /// Those of a square that is cut in two at most, each half drawn from the lists told.
    pub(crate) fn of(cut: Cut, lists: [u8; 2]) -> Self {
        let half = |nth: usize| if cut == Cut::Down { nth % 2 } else { nth / 2 };
        let quarter = |nth: usize| Quarter {
            lists: lists[half(nth)],
            ..Quarter::default()
        };
        Self {
            cut,
            quarters: std::array::from_fn(quarter),
        }
    }

    /// How the square is cut, or how each of its quarters is that move on their own: where
    /// it begins, how wide it is, and its cut.
    pub(crate) fn cuts(self) -> impl Iterator<Item = ([usize; 2], usize, Cut)> {
        let is_quartered = self.cut == Cut::Quarters;
        let (count, side) = if is_quartered { (4, 2) } else { (1, 4) };
        (0..count).map(move |nth| {
            let cut = if is_quartered {
                self.quarters[nth].cut
            } else {
                self.cut
            };
            (begin(nth), side, cut)
        })
    }
}
