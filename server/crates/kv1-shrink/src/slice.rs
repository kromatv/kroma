//! A slice, read tree by tree and written again.

use crate::code::{Coder, Reader, States, Writer};
use crate::levels::Shapes;
use crate::sets::{Head, Kind, Way};
use crate::tree::{Around, Beside, Rules, Tree, Walk};

/// A slice as it was, and what it is to become.
#[derive(Clone, Copy)]
pub(crate) struct Slice<'a> {
    pub(crate) way: &'a Way,
    pub(crate) head: &'a Head,
    pub(crate) shapes: &'a Shapes,
    /// All it says, its head included.
    pub(crate) plain: &'a [u8],
    /// How coarse its levels are to be where no block says otherwise.
    pub(crate) aim: i32,
}

/// What a slice says once it is written again, and where each row that can be read
/// apart ends in it.
pub(crate) struct Written {
    pub(crate) body: Vec<u8>,
    pub(crate) rows: Vec<usize>,
}

/// The slices of a picture so far, and the tree that is being changed.
pub(crate) struct Desk {
    tree: Tree,
    // The first tree of the slice each tree is in.
    owners: Vec<Option<usize>>,
}

struct Trees<'a> {
    slice: Slice<'a>,
    body: &'a [u8],
    count: [usize; 2],
    read: Side<Reader<'a>>,
    written: Side<Writer>,
    rows: Vec<usize>,
}

/// A slice as it is read, or as it is written.
struct Side<C> {
    coder: C,
    beside: Beside,
    // The states after the second tree of the row above.
    kept: States,
}

impl<C: Coder> Side<C> {
    fn tree(&mut self, rules: Rules, tree: &mut Tree, (at, around): ([usize; 2], Around)) {
        let (coder, beside) = (&mut self.coder, &mut self.beside);
        Walk {
            coder,
            beside,
            tree,
            rules,
        }
        .tree(at, around);
    }
}

impl Default for Desk {
    fn default() -> Self {
        Self {
            tree: Tree::new(),
            owners: Vec::new(),
        }
    }
}

impl Desk {
    /// Begins a picture of `count` trees.
    pub(crate) fn begin(&mut self, count: usize) {
        self.owners.clear();
        self.owners.resize(count, None);
    }

    fn around(&self, [across, down]: [usize; 2], width: usize) -> Around {
        let at = down * width + across;
        let is_owned =
            |is_inside: bool, back: usize| is_inside && self.owners[at - back] == self.owners[at];
        Around {
            left: is_owned(across > 0, 1),
            above: is_owned(down > 0, width),
            above_right: is_owned(down > 0 && across + 1 < width, width.saturating_sub(1)),
            above_left: is_owned(down > 0 && across > 0, width + 1),
        }
    }
}

/// Reads `slice`, has `change` see each of its trees with those around it, and writes
/// it. `None` where it does not end where it should.
pub(crate) fn rewrite(
    slice: Slice,
    desk: &mut Desk,
    mut change: impl FnMut(&mut Tree, ([usize; 2], Around)),
) -> Option<Written> {
    let mut trees = Trees::new(slice)?;
    let [across, down] = trees.count;
    let begins = slice.head.address;
    let rules = trees.rules();
    desk.tree.levels.hides_signs = slice.way.pictures.hides_signs;
    for address in begins..across * down {
        let at = [address % across, address / across];
        if at[0] == 0 && address > begins {
            let is_followed = across > 1 && desk.owners[address + 1 - across] == Some(begins);
            trees.begin_row(is_followed);
        }
        desk.owners[address] = Some(begins);
        let place = (at, desk.around(at, across));
        desk.tree.clear();
        trees.read.tree(rules, &mut desk.tree, place);
        change(&mut desk.tree, place);
        desk.tree.rewind();
        trees.written.tree(rules, &mut desk.tree, place);
        if trees.ends(at[0])? {
            return trees.written();
        }
    }
    None
}

impl<'a> Trees<'a> {
    fn new(slice: Slice<'a>) -> Option<Self> {
        let body = slice.plain.get(slice.head.body..)?;
        let film = &slice.way.film;
        let [read, written] = states(&slice);
        let beside = Beside::new(film.size[0] as usize, film.blocks[1]);
        let mut trees = Self {
            slice,
            body,
            count: film.trees(),
            read: Side {
                kept: read.clone(),
                coder: Reader::new(read, body),
                beside: beside.clone(),
            },
            written: Side {
                kept: written.clone(),
                coder: Writer::new(written),
                beside,
            },
            rows: Vec::new(),
        };
        trees.begin();
        Some(trees)
    }

    fn begin(&mut self) {
        self.read.beside.begin(self.slice.head.coarseness);
        self.written.beside.begin(self.slice.aim);
    }

    fn rules(&self) -> Rules<'a> {
        Rules {
            film: &self.slice.way.film,
            pictures: &self.slice.way.pictures,
            head: self.slice.head,
            shapes: self.slice.shapes,
        }
    }

    // A row that can be read apart from those above it follows the second tree of the
    // row above, where that is of its slice.
    fn begin_row(&mut self, is_followed: bool) {
        if !self.slice.way.pictures.has_rows_apart {
            return;
        }
        if !is_followed {
            [self.read.kept, self.written.kept] = states(&self.slice);
        }
        self.read.coder.states.follow(&self.read.kept);
        self.written.coder.states.follow(&self.written.kept);
        self.read.coder.code = self.read.coder.code.next(self.body);
        self.begin();
    }

    /// Whether the slice ends after the tree in `column`, or `None` where a row ends
    /// that should not.
    fn ends(&mut self, column: usize) -> Option<bool> {
        let ends = self.read.coder.code.ends();
        self.written.coder.end_if(ends);
        if !self.slice.way.pictures.has_rows_apart {
            return Some(ends);
        }
        if column == 1 {
            self.read.kept.follow(&self.read.coder.states);
            self.written.kept.follow(&self.written.coder.states);
        }
        if ends || column + 1 < self.count[0] {
            return Some(ends);
        }
        self.written.coder.end_if(true);
        self.rows.push(self.written.coder.bytes.len());
        self.read.coder.code.ends().then_some(false)
    }

    fn written(mut self) -> Option<Written> {
        let taken = self.read.coder.code.taken(self.body);
        let is_whole = self.body.get(taken..)?.iter().all(|byte| *byte == 0);
        self.rows.push(self.written.coder.bytes.len());
        is_whole.then_some(Written {
            body: self.written.coder.bytes,
            rows: self.rows,
        })
    }
}

// The states `slice` begins with, as it was and as it becomes.
fn states(slice: &Slice) -> [States; 2] {
    let swaps = usize::from(slice.head.drawn.swaps_states);
    let kind = match slice.head.kind {
        Kind::Alone => 0,
        Kind::One => 1 + swaps,
        Kind::Both => 2 - swaps,
    };
    [slice.head.coarseness, slice.aim].map(|coarseness| States::new(kind, coarseness))
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use crate::sets::{OfFilm, OfPictures};
    use crate::units::AFTER;

    const ROWS: usize = 3;
    const COARSENESS: i32 = 30;
    const IS_SKIPPED: u8 = 6;

    fn way() -> Way {
        let film = OfFilm {
            size: [64, 64 * ROWS as i32],
            depth: 10,
            blocks: [6; 2],
            ..OfFilm::default()
        };
        let pictures = OfPictures {
            has_rows_apart: true,
            ..OfPictures::default()
        };
        Way {
            film: Arc::new(film),
            pictures: Arc::new(pictures),
            smaller: 0,
        }
    }

    #[test]
    fn each_row_of_one_tree_begins_as_its_slice_did() {
        let way = way();
        let mut head = Head::default();
        head.kind = Kind::One;
        head.coarseness = COARSENESS;
        head.drawn.lenders = 1;
        let rows = (1..=ROWS).map(|row| {
            let mut writer = Writer::new(States::new(1, COARSENESS));
            writer.flag(IS_SKIPPED + u8::from(row > 1), true);
            (row..ROWS).take(1).for_each(|_| writer.end_if(false));
            writer.end_if(true);
            writer.bytes
        });
        let body = rows.collect::<Vec<_>>().concat();
        let plain = [&body[..], &[0; AFTER]].concat();
        let slice = Slice {
            way: &way,
            head: &head,
            shapes: &Shapes::new(),
            plain: &plain,
            aim: COARSENESS,
        };
        let mut desk = Desk::default();
        desk.begin(ROWS);

        let written = rewrite(slice, &mut desk, |_, _| ()).expect("a slice");

        assert_eq!(written.body, body);
        assert_eq!(written.rows.len(), ROWS);
    }
}
