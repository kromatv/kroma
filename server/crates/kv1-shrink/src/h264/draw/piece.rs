//! Part of a square that is worked on at once.

use crate::h264::scale::{EIGHT, FOUR, Scale, Share, in_order_of_eight, in_order_of_four};
use crate::h264::turns::{self, Rows};
use crate::lanes::Eight;
use crate::plane::Plane;

/// Which levels a square of eight samples holds, or one of four.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Sort {
    Four,
    Fours,
    Eight,
}

/// Part of a square that is worked on at once.
#[derive(Clone, Copy)]
pub(super) struct Piece {
    pub(super) sort: Sort,
    /// Where it lies in a plane, and in the order the levels are told.
    pub(super) at: usize,
    pub(super) first: usize,
    pub(super) is_alone: bool,
}

impl Piece {
    pub(super) fn high(self) -> usize {
        if self.sort == Sort::Four { 4 } else { 8 }
    }

    pub(super) fn scales(self, scale: &Scale) -> &[i32] {
        match self.sort {
            Sort::Eight => &scale.eights,
            _ => &scale.fours,
        }
    }

    pub(super) fn places(self) -> &'static [u8] {
        match self.sort {
            Sort::Eight => &EIGHT,
            _ => &FOUR,
        }
    }

    /// How its coefficients become levels.
    pub(super) fn share(self, scale: &Scale) -> &Share {
        &scale.there[usize::from(self.sort == Sort::Eight)]
    }

    /// The bits of `told`, one for each place of its first block in rows of eight, in
    /// the order the levels are told.
    pub(super) fn in_order(self, told: u64) -> u64 {
        match self.sort {
            Sort::Eight => in_order_of_eight(told),
            _ => in_order_of_four(told),
        }
    }

    /// The numbers of its blocks of levels, and where each begins in rows of eight.
    pub(super) fn blocks(self) -> impl Iterator<Item = (usize, usize)> {
        let count = if self.sort == Sort::Fours { 4 } else { 1 };
        (0..count).map(move |nth| (self.first + nth, nth % 2 * 4 + nth / 2 * 32))
    }

    pub(super) fn back(self, rows: &Rows) -> Rows {
        match self.sort {
            Sort::Eight => turns::one_back(rows),
            Sort::Fours => turns::four_back(rows),
            Sort::Four => {
                let mut back = *rows;
                let half = turns::two_back([rows[0], rows[1], rows[2], rows[3]]);
                back[..4].copy_from_slice(&half);
                back
            }
        }
    }

    pub(super) fn there(self, rows: &Rows) -> Rows {
        match self.sort {
            Sort::Eight => turns::one_there(rows),
            Sort::Fours => turns::four_there(rows),
            Sort::Four => {
                let mut there = *rows;
                let half = turns::two_there([rows[0], rows[1], rows[2], rows[3]]);
                there[..4].copy_from_slice(&half);
                there
            }
        }
    }

    /// Adds samples that are 64 times as large to those of `plane`.
    pub(super) fn add(self, plane: &mut Plane, rows: &Rows) {
        let [least, most, half] = [0, 255, 32].map(Eight::all);
        for (nth, row) in rows.iter().enumerate().take(self.high()) {
            let at = self.at + nth * plane.stride;
            let more = row.plus(half).lowered(6);
            let held = |was: Eight| was.plus(more).least(most).most(least);
            if self.sort == Sort::Four {
                held(Eight::four_at(&plane.each, at)).put_four(&mut plane.each, at);
            } else {
                held(Eight::at(&plane.each, at)).put(&mut plane.each, at);
            }
        }
    }

    /// How far the second plane is from the first.
    pub(super) fn gap(self, [was, is]: &[Plane; 2]) -> Rows {
        let mut rows = [Eight::all(0); 8];
        for (nth, row) in rows.iter_mut().enumerate().take(self.high()) {
            let at = self.at + nth * was.stride;
            *row = if self.sort == Sort::Four {
                Eight::four_at(&was.each, at).minus(Eight::four_at(&is.each, at))
            } else {
                Eight::at(&was.each, at).minus(Eight::at(&is.each, at))
            };
        }
        rows
    }
}
