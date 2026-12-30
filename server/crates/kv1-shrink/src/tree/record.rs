use super::cut::Cut;
use crate::levels::{Levels, Order, Which};

/// A square of the luma: where it begins, and its size as an exponent.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) struct Square {
    pub(crate) at: [i16; 2],
    pub(crate) size: u8,
    /// How often what it is a part of was split.
    pub(crate) depth: u8,
}

/// A block, which is drawn in one manner.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Block {
    pub(crate) square: Square,
    /// Whether nothing is told of it but whose vectors it takes.
    pub(crate) is_skipped: bool,
    /// Whether it is drawn from its own picture.
    pub(crate) is_alone: bool,
    pub(crate) has_levels: bool,
    pub(crate) cut: Cut,
    pub(super) told: ToldModes,
    /// The mode each quarter of its luma is drawn in from its own picture, and that
    /// of its chroma.
    pub(crate) modes: [u8; 4],
    pub(crate) chroma_mode: u8,
    /// How coarse its levels are, and how coarse they are to become. Once it is written
    /// again, how coarse a player takes them to be.
    pub(crate) coarseness: i8,
    pub(crate) aim: i8,
    parts: (u32, u32),
    nodes: (u32, u32),
}

/// How the modes of a block are told.
#[derive(Clone, Copy, Debug, Default)]
pub(super) struct ToldModes {
    pub(super) is_foreseen: [bool; 4],
    pub(super) which: [u8; 4],
    pub(super) chroma: u8,
}

/// A part of a block that moves on its own.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Part {
    pub(crate) at: [i16; 2],
    pub(crate) size: [u8; 2],
    /// Whose vectors it takes, by their number, where it takes any.
    pub(crate) taken: Option<u8>,
    /// Which lists it is drawn from, a bit for each.
    pub(crate) lists: u8,
    pub(crate) numbers: [u8; 2],
    /// Which of the two vectors foreseen is meant, and how far from it the vector is.
    pub(crate) is_second: [bool; 2],
    pub(crate) more: [[i16; 2]; 2],
}

/// A square whose planes are transformed whole, or one split into four.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Node {
    pub(crate) square: Square,
    /// Which quarter of the one it is a part of it is.
    pub(super) nth: u8,
    pub(crate) is_split: bool,
    /// For each plane whether it has levels, whether they are the samples themselves,
    /// and where they are.
    pub(crate) has: [bool; 3],
    pub(crate) is_plain: [bool; 3],
    pub(crate) levels: [Which; 3],
}

/// One tree of blocks.
pub(crate) struct Tree {
    /// What is told of the offsets, one number after another.
    pub(crate) offsets: Vec<u32>,
    /// Where those of the chroma begin.
    pub(super) of_chroma: usize,
    pub(crate) blocks: Vec<Block>,
    pub(crate) parts: Vec<Part>,
    pub(crate) nodes: Vec<Node>,
    pub(crate) levels: Levels,
    pub(super) next: Next,
}

/// What is to be written next.
#[derive(Clone, Copy, Debug, Default)]
pub(super) struct Next {
    pub(super) offset: usize,
    pub(super) block: usize,
    pub(super) node: usize,
}

impl Square {
    pub(crate) fn quarters(self) -> [Self; 4] {
        let half = 1 << (self.size - 1);
        [[0, 0], [half, 0], [0, half], [half, half]].map(|[across, down]| Self {
            at: [self.at[0] + across, self.at[1] + down],
            size: self.size - 1,
            depth: self.depth + 1,
        })
    }
}

impl Block {
    pub(super) fn new(square: Square) -> Self {
        Self {
            square,
            has_levels: true,
            ..Self::default()
        }
    }

    /// Whether it is drawn from its own picture quarter by quarter.
    #[inline(always)]
    pub(super) fn has_quarters(&self) -> bool {
        self.is_alone && self.cut != Cut::Whole
    }

    /// Where its parts are among those of the tree.
    #[inline(always)]
    pub(crate) fn parts(&self) -> std::ops::Range<usize> {
        self.parts.0 as usize..self.parts.1 as usize
    }

    /// Where its nodes are among those of the tree, each before those it is split
    /// into.
    #[inline(always)]
    pub(crate) fn nodes(&self) -> std::ops::Range<usize> {
        self.nodes.0 as usize..self.nodes.1 as usize
    }

    pub(super) fn has_nodes(&mut self, begins: usize, ends: usize) {
        self.nodes = (begins as u32, ends as u32);
    }

    /// The mode the luma at `at` is drawn in, or the chroma.
    #[inline(always)]
    pub(crate) fn mode(&self, is_luma: bool, at: [i16; 2]) -> u8 {
        if !is_luma {
            return self.chroma_mode;
        }
        let half = 1 << (self.square.size - 1);
        let is_far = |side: usize| usize::from(at[side] >= self.square.at[side] + half);
        self.modes[is_far(0) | is_far(1) << 1]
    }

    /// The order the levels of a plane of a node of `1 << size` samples a side are
    /// written in.
    #[inline(always)]
    pub(crate) fn order(&self, is_luma: bool, (size, at): (u32, [i16; 2])) -> Order {
        if !self.is_alone || size > 2 + u32::from(is_luma) {
            return Order::Aslant;
        }
        match self.mode(is_luma, at) {
            6..=14 => Order::Down,
            22..=30 => Order::Across,
            _ => Order::Aslant,
        }
    }
}

impl Node {
    /// The node of a whole block.
    pub(super) fn of(square: Square) -> Self {
        Self {
            square: Square { depth: 0, ..square },
            has: [false, true, true],
            ..Self::default()
        }
    }

    pub(super) fn quarters(&self) -> impl Iterator<Item = Self> + use<> {
        let has = self.has;
        let quarters = self.square.quarters().into_iter().zip(0..);
        quarters.map(move |(square, nth)| Self {
            square,
            nth,
            has,
            ..Self::default()
        })
    }

    /// Whether it is the last quarter of the one it is a part of.
    pub(crate) fn is_last(&self) -> bool {
        self.nth == 3
    }

    /// Which levels it has of a plane.
    #[inline(always)]
    pub(crate) fn held(&self, plane: usize) -> Which {
        if self.has[plane] {
            self.levels[plane]
        } else {
            Which::default()
        }
    }

    /// Says which levels of a plane are left.
    #[inline(always)]
    pub(crate) fn has_left(&mut self, plane: usize, which: Which) {
        self.levels[plane] = which;
        self.has[plane] = !which.is_none();
        self.is_plain[plane] &= self.has[plane];
    }

    /// Makes the levels of a plane those of another `step`.
    pub(crate) fn coarsen(&mut self, plane: usize, step: impl Fn(i16) -> i16, levels: &mut Levels) {
        if !self.has[plane] || self.size_of(plane).is_none() {
            return;
        }
        let mark = levels.mark();
        let which = self.levels[plane];
        for nth in 0..which.len() {
            levels.coarsen(levels.group(which, nth), &step);
        }
        self.has_left(plane, levels.since(mark));
    }

    /// The size, as an exponent, of what it holds of a plane, or `None` where another
    /// quarter holds it: the smallest squares have their chroma together.
    #[inline(always)]
    pub(crate) fn size_of(&self, plane: usize) -> Option<u32> {
        let size = u32::from(self.square.size);
        match (plane, size) {
            (0, _) => Some(size),
            (_, 2) => self.is_last().then_some(2),
            _ => Some(size - 1),
        }
    }
}

impl Tree {
    pub(crate) fn new() -> Self {
        Self {
            offsets: Vec::new(),
            of_chroma: 0,
            blocks: Vec::new(),
            parts: Vec::new(),
            nodes: Vec::new(),
            levels: Levels::new(),
            next: Next::default(),
        }
    }

    pub(crate) fn clear(&mut self) {
        self.offsets.clear();
        self.blocks.clear();
        self.parts.clear();
        self.nodes.clear();
        self.levels.clear();
        self.next = Next::default();
    }

    /// Goes back to the beginning, to be written.
    pub(crate) fn rewind(&mut self) {
        self.next = Next::default();
    }

    /// Adds the parts `block` is cut into.
    pub(super) fn cut(&mut self, block: &mut Block) {
        let begins = self.parts.len() as u32;
        let quarter = block.square.size - 2;
        for [across, down, wide, high] in block.cut.parts() {
            self.parts.push(Part {
                at: [
                    block.square.at[0] + (i16::from(*across) << quarter),
                    block.square.at[1] + (i16::from(*down) << quarter),
                ],
                size: [wide << quarter, high << quarter],
                ..Part::default()
            });
        }
        block.parts = (begins, self.parts.len() as u32);
    }
}
