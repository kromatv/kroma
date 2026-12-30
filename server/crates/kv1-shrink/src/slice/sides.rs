use super::{Held, Place, Row, Slice, Written, states};
use crate::code::{Reader, States, Writer};
use crate::levels::LevelCoder;
use crate::tree::{Beside, Tree, Walk};

/// A slice that is read.
pub(super) struct Read<'a> {
    pub(super) slice: Slice<'a>,
    body: &'a [u8],
    side: Side<Reader<'a>>,
}

/// A slice that is written.
pub(super) struct Writing<'a> {
    slice: Slice<'a>,
    side: Side<Writer>,
    rows: Vec<usize>,
}

/// What a slice is read from, or written into.
struct Side<C> {
    coder: C,
    beside: Beside,
    // The states it begins with, and those after the second tree of the row above.
    first: States,
    kept: States,
    coarseness: i32,
}

impl<C: LevelCoder> Side<C> {
    fn new(slice: &Slice, (coder, first): (C, States), coarseness: i32) -> Self {
        let film = &slice.way.film;
        let mut side = Self {
            coder,
            beside: Beside::new(film.size[0] as usize, film.blocks[1]),
            kept: first.clone(),
            first,
            coarseness,
        };
        side.beside.begin(coarseness);
        side
    }

    /// The states a row that can be read apart from those above it begins with: it
    /// follows the second tree of the row above, where that is of its slice.
    fn begin_row(&mut self, row: Row) -> &States {
        self.beside.begin(self.coarseness);
        if row == Row::Begins {
            self.kept = self.first.clone();
        }
        &self.kept
    }

    fn tree(&mut self, slice: &Slice, tree: &mut Tree, (at, around): Place) {
        Walk {
            coder: &mut self.coder,
            beside: &mut self.beside,
            tree,
            rules: slice.rules(),
        }
        .tree(at, around);
    }
}

impl<'a> Read<'a> {
    pub(super) fn new(slice: Slice<'a>) -> Option<Self> {
        let body = slice.plain.get(slice.head.body..)?;
        let coarseness = slice.head.coarseness;
        let states = states(&slice, coarseness);
        let coder = (Reader::new(states.clone(), body), states);
        Some(Self {
            slice,
            body,
            side: Side::new(&slice, coder, coarseness),
        })
    }

    /// Reads a tree. Whether the slice ends after it, or `None` where a row ends that
    /// should not.
    pub(super) fn next(&mut self, tree: &mut Tree, place: Place, row: Row) -> Option<bool> {
        let side = &mut self.side;
        if row != Row::GoesOn {
            let states = side.begin_row(row).clone();
            side.coder.states.follow(&states);
            side.coder.code = side.coder.code.next(self.body);
        }
        tree.clear();
        side.tree(&self.slice, tree, place);
        let is_last = side.coder.code.ends();
        let column = place.0[0];
        if column == 1 {
            side.kept.follow(&side.coder.states);
        }
        if is_last || !self.slice.ends_row(column) {
            return Some(is_last);
        }
        side.coder.code.ends().then_some(false)
    }

    /// Whether nothing is left after its last tree.
    pub(super) fn is_whole(&self) -> bool {
        let taken = self.side.coder.code.taken(self.body);
        let left = self.body.get(taken..);
        left.is_some_and(|left| left.iter().all(|byte| *byte == 0))
    }
}

impl<'a> Writing<'a> {
    pub(super) fn new(slice: Slice<'a>) -> Self {
        let states = states(&slice, slice.aim);
        let coder = (Writer::new(states.clone()), states);
        Self {
            slice,
            side: Side::new(&slice, coder, slice.aim),
            rows: Vec::new(),
        }
    }

    /// Writes a tree.
    pub(super) fn next(&mut self, held: &mut Held) {
        let side = &mut self.side;
        if held.row != Row::GoesOn {
            let states = side.begin_row(held.row).clone();
            side.coder.states.follow(&states);
        }
        held.tree.rewind();
        side.tree(&self.slice, &mut held.tree, held.place);
        side.coder.end_if(held.is_last);
        let column = held.place.0[0];
        if column == 1 {
            side.kept.follow(&side.coder.states);
        }
        if !held.is_last && self.slice.ends_row(column) {
            side.coder.end_if(true);
            self.rows.push(side.coder.bytes.len());
        }
    }

    pub(super) fn end(mut self) -> Written {
        self.rows.push(self.side.coder.bytes.len());
        Written {
            smaller: self.slice.smaller,
            aim: self.slice.aim,
            body: self.side.coder.bytes,
            rows: self.rows,
        }
    }
}
