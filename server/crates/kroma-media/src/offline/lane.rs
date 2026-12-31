//! A download carried by several connections at once: a phone far away takes only so much at
//! a time on each of them.

use std::iter;
use std::ops::Range;

const BLOCKS: Range<u64> = 64 << 10..1 << 40;

/// One of the connections that carry a download together. They take its blocks in turn: the
/// `nth` of so many has the `nth` block, and then every one that is its turn again.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Lane {
    nth: usize,
    of: u64,
    block: u64,
}

impl Lane {
    pub(super) const MOST: usize = 8;

    /// The `nth` of the lanes that take blocks of so many bytes, from 0 on. `None` where
    /// there is no such one, or where a download is not cut that way.
    pub fn new((nth, of): (usize, usize), block: u64) -> Option<Self> {
        let is_one = nth < of && of <= Self::MOST && BLOCKS.contains(&block);
        is_one.then_some(Self { nth, of: of as u64, block })
    }

    pub(super) fn nth(self) -> usize {
        self.nth
    }

    /// What is known by `tag` as a whole, as far as this lane carries it.
    pub(super) fn tag(self, tag: &str) -> String {
        let Self { nth, of, block } = self;
        format!("{tag}-{nth}.{of}.{block:x}")
    }

    /// Where the byte at `at` of the lane is in the download, up to the end of its block.
    pub(super) fn place(self, at: u64) -> Range<u64> {
        let begins = (at / self.block * self.of + self.nth as u64) * self.block;
        begins + at % self.block..begins + self.block
    }

    /// Where the bytes in `range` of the lane are in the download, block by block.
    pub(super) fn places(self, range: Range<u64>) -> impl Iterator<Item = Range<u64>> {
        let mut left = range;
        iter::from_fn(move || {
            let place = self.place(left.start);
            let end = place.end.min(place.start + (left.end - left.start));
            left.start += end - place.start;
            Some(place.start..end).filter(|place| !place.is_empty())
        })
    }

    /// How many bytes it carries of a download of so many.
    pub(super) fn share(self, bytes: u64) -> u64 {
        let turn = self.block * self.of;
        let of_the_last = (bytes % turn).saturating_sub(self.nth as u64 * self.block);
        bytes / turn * self.block + of_the_last.min(self.block)
    }
}

#[cfg(test)]
mod tests;
