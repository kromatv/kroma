//! A slice, read tree by tree and written again.

mod desk;
mod sides;

pub(crate) use desk::{Desk, rewrite};

use crate::code::States;
use crate::levels::Shapes;
use crate::sets::{Head, Kind, Smaller, Way};
use crate::tree::{Around, Rules, Tree};

/// A slice as it was, and what it is to become.
#[derive(Clone, Copy)]
pub(crate) struct Slice<'a> {
    pub(crate) way: &'a Way,
    pub(crate) head: &'a Head,
    pub(crate) shapes: &'a Shapes,
    /// All it says, its head included.
    pub(crate) plain: &'a [u8],
    /// What it is decoded by once it is smaller.
    pub(crate) smaller: Smaller,
    /// How coarse its levels are to be where no block says otherwise.
    pub(crate) aim: i32,
}

/// What a slice says once it is written again, and where each row that can be read
/// apart ends in it.
pub(crate) struct Written {
    pub(crate) smaller: Smaller,
    pub(crate) aim: i32,
    pub(crate) body: Vec<u8>,
    pub(crate) rows: Vec<usize>,
}

/// Where a tree lies among those of its picture, and which of those around it belong to
/// its slice.
pub(crate) type Place = ([usize; 2], Around);

/// What makes the trees of a slice smaller.
pub(crate) trait Change {
    /// How many trees it has to see after one before that one is changed.
    fn ahead(&self) -> usize {
        0
    }

    /// Sees a tree as it is read.
    fn see(&mut self, _: &Tree, _: Place) {}

    /// Makes a tree smaller.
    fn change(&mut self, tree: &mut Tree, place: Place);

    /// Sees a tree once it is written.
    fn written(&mut self, _: &Tree) {}
}

/// A tree that was read, and is to be written.
struct Held {
    tree: Tree,
    place: Place,
    row: Row,
    /// Whether it is the last of its slice.
    is_last: bool,
}

/// Whether a tree begins a row that can be read apart, and whether that goes on from the
/// second tree of the row above.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Row {
    GoesOn,
    Begins,
    Follows,
}

impl<'a> Slice<'a> {
    fn rules(&self) -> Rules<'a> {
        Rules {
            film: &self.way.film,
            pictures: &self.way.pictures,
            head: self.head,
            shapes: self.shapes,
            offsets_left: self.head.offsets_left(self.smaller),
        }
    }

    /// Whether the tree in `column` is the last of a row that can be read apart.
    fn ends_row(&self, column: usize) -> bool {
        self.way.pictures.has_rows_apart && column + 1 == self.way.film.trees()[0]
    }
}

// The states `slice` begins with where its levels are so coarse.
fn states(slice: &Slice, coarseness: i32) -> States {
    let swaps = usize::from(slice.head.drawn.swaps_states);
    let kind = match slice.head.kind {
        Kind::Alone => 0,
        Kind::One => 1 + swaps,
        Kind::Both => 2 - swaps,
    };
    States::new(kind, coarseness)
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use crate::code::{Coder, Writer};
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
            ..Way::default()
        }
    }

    struct AsItIs;

    impl Change for AsItIs {
        fn change(&mut self, _: &mut Tree, _: Place) {}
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
            smaller: Smaller::default(),
            aim: COARSENESS,
        };
        let mut desk = Desk::default();
        desk.begin(ROWS);

        let written = rewrite(slice, &mut desk, &mut AsItIs).expect("a slice");

        assert_eq!(written.body, body);
        assert_eq!(written.rows.len(), ROWS);
    }
}
