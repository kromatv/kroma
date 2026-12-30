//! A slice, read square by square and written again.

use std::collections::VecDeque;

use super::block::Block;
use super::code::states;
use super::levels::{LevelCoder, Levels};
use super::sets::{Head, Way};
use super::walk::{Near, Rules, Walk};
use crate::code::{Reader, Writer};
use crate::sets::Kind;

/// A slice as it was, and how coarse its levels are to be where no square says otherwise.
#[derive(Clone, Copy)]
pub(crate) struct Slice<'a> {
    pub(crate) way: &'a Way,
    pub(crate) head: &'a Head,
    /// All it says, its head included.
    pub(crate) plain: &'a [u8],
    pub(crate) aim: i32,
}

/// What makes the squares of a slice smaller.
pub(crate) trait Change {
    /// How many squares it has to see after one before that one is changed.
    fn ahead(&self) -> usize {
        0
    }

    /// Sees a square as it is read.
    fn see(&mut self, _: &Square) {}

    /// Makes a square smaller. `None` where it is not one that can be drawn.
    fn change(&mut self, square: &mut Square) -> Option<()>;

    /// Sees a square once it is written.
    fn written(&mut self, _: &Square) {}
}

/// A square that was read, and is to be written.
pub(crate) struct Square {
    /// Its number among those of its picture.
    pub(crate) address: usize,
    /// Whether it is the last of its slice.
    is_last: bool,
    pub(crate) block: Block,
    pub(crate) levels: Levels,
}

/// The squares of a slice that are being changed.
#[derive(Default)]
pub(crate) struct Desk {
    held: VecDeque<Box<Square>>,
    free: VecDeque<Box<Square>>,
}

/// What a slice is read from, or written into.
struct Side<'a, C> {
    coder: C,
    near: Near,
    rules: Rules<'a>,
    columns: usize,
}

impl<'a, C: LevelCoder> Side<'a, C> {
    fn new(slice: &Slice<'a>, coder: C, coarseness: i32) -> Self {
        let columns = slice.way.film.blocks[0];
        Self {
            coder,
            near: Near::new(columns, coarseness),
            rules: Rules {
                film: &slice.way.film,
                pictures: &slice.way.pictures,
                head: slice.head,
            },
            columns,
        }
    }

    /// Reads or writes a square, and says whether its slice ends with it.
    #[inline(always)]
    fn go(&mut self, square: &mut Square) -> Option<()> {
        let mut walk = Walk {
            coder: &mut self.coder,
            near: &mut self.near,
            rules: self.rules,
        };
        let column = square.address % self.columns;
        walk.square(column, (&mut square.block, &mut square.levels))?;
        square.is_last = walk.ends(square.is_last);
        Some(())
    }
}

impl Desk {
    /// Reads on until `count` squares are held or the slice ends. `address` is the next
    /// one, or `None` once there is none.
    fn read_on(
        &mut self,
        (slice, address): (&mut Side<Reader>, &mut Option<usize>),
        count: usize,
        change: &mut impl Change,
    ) -> Option<()> {
        let [across, down] = slice.rules.film.blocks;
        while self.held.len() < count {
            let Some(next) = address.filter(|next| *next < across * down) else {
                return address.is_none().then_some(());
            };
            let mut square = self
                .free
                .pop_back()
                .unwrap_or_else(|| Box::new(Square::new()));
            square.begin(next);
            slice.go(&mut square)?;
            change.see(&square);
            *address = (!square.is_last).then_some(next + 1);
            self.held.push_back(square);
        }
        Some(())
    }
}

impl Square {
    fn new() -> Self {
        Self {
            address: 0,
            is_last: false,
            block: Block::default(),
            levels: Levels::new(),
        }
    }

    fn begin(&mut self, address: usize) {
        self.address = address;
        self.block = Block::default();
        self.levels.clear();
    }
}

/// Reads `slice`, has `change` make each of its squares smaller, and writes it. `None`
/// where it does not end where it should.
pub(crate) fn rewrite(slice: &Slice, desk: &mut Desk, change: &mut impl Change) -> Option<Vec<u8>> {
    let left = desk.held.drain(..);
    desk.free.extend(left);
    let body = slice.plain.get(slice.head.body..)?;
    let way = if slice.head.kind == Kind::Alone {
        0
    } else {
        slice.head.states
    };
    let coarseness = slice.head.coarseness;
    let reader = Reader::new(states(way, coarseness), body);
    let mut read = Side::new(slice, reader, coarseness);
    let writer = Writer::new(states(way, slice.aim));
    let mut written = Side::new(slice, writer, slice.aim);
    let mut address = Some(slice.head.first);
    let count = 1 + change.ahead();
    loop {
        desk.read_on((&mut read, &mut address), count, change)?;
        let Some(mut square) = desk.held.pop_front() else {
            break;
        };
        change.change(&mut square)?;
        written.go(&mut square)?;
        change.written(&square);
        desk.free.push_back(square);
    }
    let left = body.get(read.coder.code.taken(body)..)?;
    let is_whole = left.iter().all(|byte| *byte == 0);
    is_whole.then_some(written.coder.bytes)
}
