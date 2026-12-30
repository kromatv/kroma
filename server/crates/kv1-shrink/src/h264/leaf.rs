//! Pictures no other is drawn from. What is lost in them is not handed on, so that they
//! are not drawn, but for the squares drawn from what is beside them, and for what is
//! beside those: there it would grow from one square to the next.

use super::block::{Block, EVENS};
use super::draw::Draw;
use super::left::{Chroma, coarsen, settle};
use super::levels::Levels;
use super::sets::OfFilm;
use super::slice::{Change, Square};
use crate::coarser::{Coarser, Step};

/// Which squares of a picture others beside them are drawn from.
#[derive(Default)]
pub(crate) struct Lending {
    across: usize,
    each: Vec<bool>,
}

/// Makes the squares of a slice smaller.
pub(crate) struct Leaf<'a> {
    draw: Draw<'a>,
    lending: &'a mut Lending,
    coarser: Coarser,
    chroma: Chroma,
}

impl Lending {
    /// Forgets another picture, for one of `film`.
    pub(crate) fn begin(&mut self, film: &OfFilm) {
        let [across, down] = film.blocks;
        self.across = across;
        self.each.clear();
        self.each.resize(across * down, false);
    }

    /// Has what is at the left of a square and above it lend to it.
    fn lend_to(&mut self, address: usize) {
        let column = address % self.across;
        if column > 0 {
            self.each[address - 1] = true;
        }
        if let Some(above) = address.checked_sub(self.across) {
            let first = above - usize::from(column > 0);
            let last = above + usize::from(column + 1 < self.across);
            self.each[first..=last].fill(true);
        }
    }
}

impl<'a> Leaf<'a> {
    pub(crate) fn new(draw: Draw<'a>, lending: &'a mut Lending, chroma: Chroma) -> Self {
        Self {
            coarser: Coarser::new(8, chroma.shifts, [chroma.more, 0]),
            chroma,
            draw,
            lending,
        }
    }

    /// Makes the levels of a square coarser as they are. Those of the chroma stay so, but
    /// for the ones that would be gone.
    fn coarsen(&self, block: &mut Block, levels: &mut Levels) {
        let [luma, chromas @ ..] = self.coarser.of(block.coarseness as i8);
        for which in &mut block.levels[..=EVENS] {
            *which = levels.coarsen(*which, |level| luma.of(level));
        }
        for (plane, chroma) in chromas.iter().enumerate() {
            coarsen((block, plane), levels, |level| unless_gone(level, chroma));
        }
    }
}

fn unless_gone(level: i16, by: &Step) -> i16 {
    if by.of(level) == 0 { 0 } else { level }
}

impl Change for Leaf<'_> {
    fn ahead(&self) -> usize {
        self.lending.across + 1
    }

    fn see(&mut self, square: &Square) {
        if square.block.is_alone() {
            self.lending.lend_to(square.address);
        }
    }

    fn change(&mut self, square: &mut Square) -> Option<()> {
        self.draw.follow(square)?;
        let had = square.block.held;
        let aim = self.draw.aim(&square.block);
        self.chroma
            .fit((&mut square.block, aim), &mut square.levels);
        if square.block.is_alone() || self.lending.each[square.address] {
            self.draw.square(square);
        } else if had != 0 {
            self.coarsen(&mut square.block, &mut square.levels);
        }
        square.block.coarseness = aim;
        if had != 0 {
            settle(&mut square.block);
            self.draw.skip(square);
        }
        Some(())
    }
}
