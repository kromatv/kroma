use crate::h264::block::{Block, CHROMA_EVENS, EVENS, Face};

/// How wide what is kept of the squares of four of a square is, with those at its left.
const WIDE: usize = 5;
pub(super) const WIDE_QUARTERS: usize = 3;

/// What the flags of a square are foreseen by: what those at its left and above say.
#[derive(Clone)]
pub(crate) struct Near {
    /// How coarse the levels of the last square were, and whether that was told anew.
    pub(crate) coarseness: i32,
    pub(super) is_changed: bool,
    pub(super) left: Of,
    pub(super) above: Of,
    pub(super) grid: Grid,
    rows: Vec<(Of, Row)>,
}

/// What a square says of itself.
#[derive(Clone, Copy, Default)]
pub(super) struct Of {
    pub(super) is_there: bool,
    pub(super) is_skipped: bool,
    pub(super) face: Face,
    pub(super) is_foreseen: bool,
    pub(super) is_in_eights: bool,
    pub(super) has_chroma_way: bool,
    pub(super) held: u8,
    /// Whether it has levels that are even, of the luma and of both kinds of chroma, a
    /// bit for each.
    pub(super) evens: u8,
}

/// What the squares of four of a square say, and those of its left and above it: the
/// first of a row is at its left, and the first row above.
#[derive(Clone, Default)]
pub(super) struct Grid {
    /// How far their vectors were from the foreseen ones, in each list.
    pub(super) further: [[[u8; 2]; WIDE * WIDE]; 2],
    /// Whether their quarters are drawn from another picture than the first.
    pub(super) is_later: [[u8; WIDE_QUARTERS * WIDE_QUARTERS]; 2],
    pub(super) has: [u8; WIDE * WIDE],
    pub(super) has_chroma: [[u8; WIDE_QUARTERS * WIDE_QUARTERS]; 2],
}

/// The last row of a square.
#[derive(Clone, Copy, Default)]
struct Row {
    further: [[[u8; 2]; 4]; 2],
    is_later: [[u8; 2]; 2],
    has: [u8; 4],
    has_chroma: [[u8; 2]; 2],
}

/// Where a square of four is kept.
#[inline(always)]
pub(super) fn at([across, down]: [usize; 2]) -> usize {
    WIDE * (down + 1) + across + 1
}

/// Where a quarter is kept.
#[inline(always)]
pub(super) fn at_quarter([across, down]: [usize; 2]) -> usize {
    WIDE_QUARTERS * (down + 1) + across + 1
}

/// The state among four that foresees what is kept at `at`, by those at its left and above.
#[inline(always)]
pub(super) fn beside(all: &[u8], at: usize, wide: usize) -> usize {
    usize::from(all[at - 1]) + 2 * usize::from(all[at - wide])
}

/// Hands on the last column of a square to the one at its right, and answers the last row.
fn turn<T: Copy, const SIDE: usize>(all: &mut [T], wide: usize) -> [T; SIDE] {
    let row = std::array::from_fn(|nth| all[wide * SIDE + 1 + nth]);
    for down in 1..=SIDE {
        all[wide * down] = all[wide * down + SIDE];
    }
    row
}

impl Near {
    /// For a slice whose squares lie in so many columns, and whose levels are so coarse.
    pub(crate) fn new(columns: usize, coarseness: i32) -> Self {
        Self {
            coarseness,
            is_changed: false,
            left: Of::default(),
            above: Of::default(),
            grid: Grid::default(),
            rows: vec![Default::default(); columns],
        }
    }

    pub(super) fn go_to(&mut self, column: usize) {
        if column == 0 {
            self.left = Of::default();
            self.grid = Grid::default();
        }
        let (of, row) = self.rows[column];
        self.above = of;
        let Grid {
            further,
            is_later,
            has,
            has_chroma,
        } = &mut self.grid;
        has[1..WIDE].copy_from_slice(&row.has);
        for nth in 0..2 {
            further[nth][1..WIDE].copy_from_slice(&row.further[nth]);
            is_later[nth][1..WIDE_QUARTERS].copy_from_slice(&row.is_later[nth]);
            has_chroma[nth][1..WIDE_QUARTERS].copy_from_slice(&row.has_chroma[nth]);
        }
        self.grid.clear();
    }

    /// How many of the two beside are so.
    #[inline(always)]
    pub(super) fn count(&self, is_so: impl Fn(&Of) -> bool) -> usize {
        usize::from(is_so(&self.left)) + usize::from(is_so(&self.above))
    }

    /// Which of the two beside are so, a bit for each.
    #[inline(always)]
    pub(super) fn which(&self, is_so: impl Fn(&Of) -> bool) -> usize {
        usize::from(is_so(&self.left)) + 2 * usize::from(is_so(&self.above))
    }

    /// Begins the levels of a square. Where none is beside it, one that is drawn from its
    /// own picture stands as if there were some.
    pub(super) fn begin(&mut self, is_alone: bool) {
        let filling = u8::from(is_alone);
        let Grid {
            has, has_chroma, ..
        } = &mut self.grid;
        if !self.left.is_there {
            self.left.evens = filling * 7;
            (1..WIDE).for_each(|row| has[row * WIDE] = filling);
            for has in has_chroma.iter_mut() {
                (1..WIDE_QUARTERS).for_each(|row| has[row * WIDE_QUARTERS] = filling);
            }
        }
        if !self.above.is_there {
            self.above.evens = filling * 7;
            has[1..WIDE].fill(filling);
            for has in has_chroma.iter_mut() {
                has[1..WIDE_QUARTERS].fill(filling);
            }
        }
    }

    /// Goes on after `block`.
    pub(super) fn pass(&mut self, column: usize, block: &Block) {
        let has = |nth: usize| u8::from(!block.levels[nth].is_none());
        let of = Of {
            is_there: true,
            is_skipped: block.is_skipped,
            face: block.face,
            is_foreseen: block.is_foreseen(),
            is_in_eights: block.is_in_eights,
            has_chroma_way: block.is_alone() && block.chroma_way != 0,
            held: if block.is_skipped { 0 } else { block.held },
            evens: has(EVENS) | has(CHROMA_EVENS) << 1 | has(CHROMA_EVENS + 1) << 2,
        };
        self.left = of;
        self.rows[column] = (of, self.grid.turn());
    }
}

/// Lets go of what a square of `SIDE` by `SIDE` says, and keeps what those beside it do.
fn clear<T: Copy + Default, const SIDE: usize>(all: &mut [T], wide: usize) {
    for row in all.chunks_exact_mut(wide).skip(1) {
        row[1..=SIDE].fill(T::default());
    }
}

impl Grid {
    fn clear(&mut self) {
        clear::<_, 4>(&mut self.has, WIDE);
        for nth in 0..2 {
            clear::<_, 4>(&mut self.further[nth], WIDE);
            clear::<_, 2>(&mut self.is_later[nth], WIDE_QUARTERS);
            clear::<_, 2>(&mut self.has_chroma[nth], WIDE_QUARTERS);
        }
    }

    fn turn(&mut self) -> Row {
        let further = self.further.each_mut();
        let is_later = self.is_later.each_mut();
        let has_chroma = self.has_chroma.each_mut();
        Row {
            further: further.map(|all| turn(all, WIDE)),
            is_later: is_later.map(|all| turn(all, WIDE_QUARTERS)),
            has: turn(&mut self.has, WIDE),
            has_chroma: has_chroma.map(|all| turn(all, WIDE_QUARTERS)),
        }
    }
}
