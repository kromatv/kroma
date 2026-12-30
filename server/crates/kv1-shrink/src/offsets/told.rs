use super::Offsets;
use crate::slice::Place;

/// What is added to each tree of a picture.
#[derive(Clone, Debug, Default)]
pub(crate) struct Told {
    across: usize,
    trees: Vec<Offsets>,
    /// Whether each row of trees has nothing to do with the one above it.
    cuts: Vec<bool>,
}

/// What a tree says, one number after another.
struct Says<'a>(std::slice::Iter<'a, u32>);

impl Says<'_> {
    fn next(&mut self) -> u32 {
        self.0.next().copied().unwrap_or_default()
    }

    fn offsets(&mut self) -> Offsets {
        if self.next() == 0 {
            return Offsets::None;
        }
        let is_in_bands = self.next() == 0;
        let mut by = [(); 4].map(|()| self.next() as i16);
        if is_in_bands {
            for by in by.iter_mut().filter(|by| **by > 0) {
                *by = if self.next() == 1 { -*by } else { *by };
            }
            return Offsets::Bands(self.next() as u8, by);
        }
        Offsets::Edges(self.next() as u8, [by[0], by[1], -by[2], -by[3]])
    }
}

impl Told {
    /// Forgets another picture, for one of so many trees across and down.
    pub(crate) fn begin(&mut self, [across, down]: [usize; 2]) {
        self.across = across;
        self.trees.clear();
        self.trees.resize(across * down, Offsets::None);
        self.cuts.clear();
        self.cuts.resize(down, false);
    }

    /// Those of trees one after another, `across` in a row.
    #[cfg(test)]
    pub(super) fn all(across: usize, trees: Vec<Offsets>) -> Self {
        let cuts = vec![false; trees.len() / across];
        Self {
            across,
            trees,
            cuts,
        }
    }

    pub(crate) fn is_none(&self) -> bool {
        self.trees.iter().all(|tree| *tree == Offsets::None)
    }

    pub(super) fn of(&self, [column, row]: [usize; 2]) -> Offsets {
        self.trees[row * self.across + column]
    }

    /// Has the trees of a row and those of the one above it lie as at the ends of a
    /// picture.
    pub(crate) fn cut(&mut self, row: usize) {
        self.cuts[row] = true;
    }

    pub(super) fn is_cut(&self, row: usize) -> bool {
        self.cuts.get(row).copied().unwrap_or_default()
    }

    /// Learns what the tree at a place `says`, or takes what one `around` it has.
    pub(crate) fn learn(&mut self, ([column, row], around): Place, says: &[u32]) {
        let at = row * self.across + column;
        let mut says = Says(says.iter());
        for (is_there, back) in [(around.left, 1), (around.above, self.across)] {
            if is_there && says.next() == 1 {
                self.trees[at] = self.trees[at - back];
                return;
            }
        }
        self.trees[at] = says.offsets();
    }
}
