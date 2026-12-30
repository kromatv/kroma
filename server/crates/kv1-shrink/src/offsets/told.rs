use super::Offsets;
use crate::slice::Place;

/// What is added to the luma of a tree, and to both planes of its chroma.
pub(super) type OfTree = [Offsets; 3];

/// What is added to each tree of a picture.
#[derive(Clone, Debug, Default)]
pub(crate) struct Told {
    across: usize,
    trees: Vec<OfTree>,
    /// Whether each row of trees has nothing to do with the one above it.
    cuts: Vec<bool>,
}

/// What a tree says, one number after another.
struct Says<'a>(std::slice::Iter<'a, u32>);

impl Says<'_> {
    fn next(&mut self) -> u32 {
        self.0.next().copied().unwrap_or_default()
    }

    /// What it says of `COUNT` planes that are smoothed in one manner.
    fn offsets<const COUNT: usize>(&mut self) -> [Offsets; COUNT] {
        if self.next() == 0 {
            return [Offsets::None; COUNT];
        }
        if self.next() == 0 {
            return [(); COUNT].map(|()| self.bands());
        }
        let mut way = None;
        [(); COUNT].map(|()| {
            let by = self.sizes();
            let way = *way.get_or_insert_with(|| self.next() as u8);
            Offsets::Edges(way, [by[0], by[1], -by[2], -by[3]])
        })
    }

    fn sizes(&mut self) -> [i16; 4] {
        [(); 4].map(|()| self.next() as i16)
    }

    fn bands(&mut self) -> Offsets {
        let mut by = self.sizes();
        for by in by.iter_mut().filter(|by| **by > 0) {
            *by = if self.next() == 1 { -*by } else { *by };
        }
        Offsets::Bands(self.next() as u8, by)
    }
}

impl Told {
    /// Forgets another picture, for one of so many trees across and down.
    pub(crate) fn begin(&mut self, [across, down]: [usize; 2]) {
        self.across = across;
        self.trees.clear();
        self.trees.resize(across * down, OfTree::default());
        self.cuts.clear();
        self.cuts.resize(down, false);
    }

    /// Those of trees one after another, `across` in a row.
    #[cfg(test)]
    pub(super) fn all(across: usize, trees: Vec<Offsets>) -> Self {
        let trees: Vec<OfTree> = trees.into_iter().map(|of_luma| [of_luma; 3]).collect();
        let cuts = vec![false; trees.len() / across];
        Self {
            across,
            trees,
            cuts,
        }
    }

    /// Whether nothing is added to a plane.
    pub(super) fn is_none(&self, plane: usize) -> bool {
        self.trees.iter().all(|tree| tree[plane] == Offsets::None)
    }

    pub(super) fn of(&self, plane: usize, [column, row]: [usize; 2]) -> Offsets {
        self.trees[row * self.across + column][plane]
    }

    /// Has the trees of a row and those of the one above it lie as at the ends of a
    /// picture.
    pub(crate) fn cut(&mut self, row: usize) {
        self.cuts[row] = true;
    }

    pub(super) fn is_cut(&self, row: usize) -> bool {
        self.cuts.get(row).copied().unwrap_or_default()
    }

    /// Learns what the tree at a place `says` of the luma and of the chroma, where it says
    /// anything of them, or takes what one `around` it has.
    pub(crate) fn learn(
        &mut self,
        ([column, row], around): Place,
        (says, [has_luma, has_chroma]): (&[u32], [bool; 2]),
    ) {
        let at = row * self.across + column;
        let mut says = Says(says.iter());
        for (is_there, back) in [(around.left, 1), (around.above, self.across)] {
            if is_there && says.next() == 1 {
                self.trees[at] = self.trees[at - back];
                return;
            }
        }
        let [luma] = if has_luma {
            says.offsets()
        } else {
            [Offsets::None]
        };
        let [second, third] = if has_chroma {
            says.offsets()
        } else {
            [Offsets::None; 2]
        };
        self.trees[at] = [luma, second, third];
    }
}
