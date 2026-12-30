//! Pictures that others are drawn from: every square of them is drawn, and their edges are
//! smoothed once they are whole.

use super::block::PLACES;
use super::draw::Draw;
use super::edges::Mark;
use super::left::{Chroma, settle};
use super::slice::{Change, Square};

/// Makes the squares of a slice smaller.
pub(crate) struct Leaning<'a> {
    pub(crate) draw: Draw<'a>,
    pub(crate) marks: &'a mut Vec<Mark>,
    pub(crate) chroma: Chroma,
}

/// Which of its squares of four hold levels of the luma, a bit for each.
fn has(square: &Square) -> u16 {
    let block = &square.block;
    let places = PLACES.into_iter().enumerate();
    places.fold(0, |has, (nth, [across, down])| {
        let of = if block.is_in_eights { nth & 12 } else { nth };
        has | u16::from(!block.levels[of].is_none()) << (across + 4 * down)
    })
}

impl Change for Leaning<'_> {
    fn change(&mut self, square: &mut Square) -> Option<()> {
        self.draw.follow(square)?;
        let mark = &mut self.marks[square.address];
        mark.coarseness[0] = square.block.coarseness as u8;
        mark.has[0] = has(square);
        mark.is_alone = square.block.is_alone();
        mark.is_in_eights = square.block.is_in_eights;
        let had = square.block.held;
        let aim = self.draw.aim(&square.block);
        self.chroma
            .fit((&mut square.block, aim), &mut square.levels);
        self.marks[square.address].is_whole = self.draw.square(square);
        square.block.coarseness = aim;
        if had != 0 {
            settle(&mut square.block);
            self.draw.skip(square);
        }
        Some(())
    }

    fn written(&mut self, square: &Square) {
        let mark = &mut self.marks[square.address];
        mark.coarseness[1] = square.block.coarseness as u8;
        mark.has[1] = has(square);
    }
}
