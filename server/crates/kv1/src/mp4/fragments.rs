//! The pictures of a film cut in fragments, as a program writes one that goes on.

use std::ops::Range;

use crate::bytes::read_u32;
use crate::track::Track;

use super::boxes::{Found, boxes, inside};
use super::tracks::described;

const TELLS_PLACE: u32 = 0x1;
const TELLS_FIRST: u32 = 0x4;
const EVERY_DURATION: u32 = 0x100;
const EVERY_SIZE: u32 = 0x200;
const EVERY_FLAGS: u32 = 0x400;
const EVERY_SHIFT: u32 = 0x800;
const USUAL_SIZE: u32 = 0x10;

/// What the first track of `film` is coded as, and where each of its pictures is, in
/// the order they are decoded. `None` where they are shown in another order, or are not
/// all there.
pub(crate) fn pictures(film: &[u8]) -> Option<(Track, Vec<Range<usize>>)> {
    let mdia = inside(film, &[b"moov", b"trak", b"mdia"])?;
    let entries = inside(mdia, &[b"minf", b"stbl", b"stsd"])?;
    let track = described(inside(mdia, &[b"hdlr"])?, entries)?;
    let mut pictures = Vec::new();
    for found in boxes(film, 0..film.len()).filter(|found| found.kind == *b"moof") {
        pictures.extend(run(film, found)?);
    }
    let is_there = |picture: &Range<usize>| film.get(picture.clone()).is_some();
    pictures.iter().all(is_there).then_some((track, pictures))
}

fn run(film: &[u8], moof: Found) -> Option<Vec<Range<usize>>> {
    let traf = inside(film.get(moof.inside)?, &[b"traf"])?;
    let usual = usual_size(inside(traf, &[b"tfhd"])?);
    let run = Run::read(inside(traf, &[b"trun"])?).filter(Run::is_in_order)?;
    let mut at = moof.at + run.place;
    let picture = |nth| {
        let from = at;
        at = at.checked_add(run.of(nth, EVERY_SIZE).or(usual)? as usize)?;
        Some(from..at)
    };
    (0..run.count).map(picture).collect()
}

/// The pictures of a fragment: how many, where the first is, and which values are told
/// of each.
struct Run<'a> {
    told: u32,
    count: usize,
    place: usize,
    values: &'a [u8],
}

impl<'a> Run<'a> {
    fn read(trun: &'a [u8]) -> Option<Self> {
        let told = read_u32(trun, 0)?;
        let before = 8 + 4 * (told & (TELLS_PLACE | TELLS_FIRST)).count_ones() as usize;
        Some(Self {
            told,
            count: read_u32(trun, 4)? as usize,
            place: read_u32(trun, 8).filter(|_| told & TELLS_PLACE != 0)? as usize,
            values: trun.get(before..)?,
        })
    }

    // Whether each picture is shown as long after it is decoded as the first one.
    fn is_in_order(&self) -> bool {
        let shift = self.of(0, EVERY_SHIFT);
        (0..self.count).all(|nth| self.of(nth, EVERY_SHIFT) == shift)
    }

    // What is told as `which` of the picture `nth`. The lower ones are before it.
    fn of(&self, nth: usize, which: u32) -> Option<u32> {
        let every = self.told & (EVERY_DURATION | EVERY_SIZE | EVERY_FLAGS | EVERY_SHIFT);
        let before = (every & (which - 1)).count_ones() as usize;
        let at = 4 * (nth * every.count_ones() as usize + before);
        read_u32(self.values, at).filter(|_| self.told & which != 0)
    }
}

fn usual_size(header: &[u8]) -> Option<u32> {
    const BEFORE: [(u32, usize); 3] = [(0x1, 8), (0x2, 4), (0x8, 4)];
    let told = read_u32(header, 0)?;
    let before = BEFORE.iter().filter(|(says, _)| told & says != 0);
    let at = 8 + before.map(|(_, len)| len).sum::<usize>();
    read_u32(header, at).filter(|_| told & USUAL_SIZE != 0)
}

#[cfg(test)]
pub(crate) mod tests;
