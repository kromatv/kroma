use super::shape::{FORESEEN, Seen, Shape};
use crate::code::{Saying, Writer};

/// Writes the levels of a block, each at its place.
#[inline(never)]
pub(super) fn write(writer: &mut Writer, shape: &Shape, (places, levels): (&[u8], &[i16])) {
    let mut saying = Saying::of(writer);
    write_places(&mut saying, shape, places);
    let mut seen = Seen::default();
    for level in levels.iter().rev() {
        let size = u32::from(level.unsigned_abs());
        write_size(&mut saying, size, seen.states(shape));
        seen.learn(size > 1);
        saying.plain(1, u32::from(*level < 0));
    }
    saying.end();
}

/// Says which places hold levels.
#[inline(always)]
fn write_places(saying: &mut Saying, shape: &Shape, places: &[u8]) {
    let last = places.last().map_or(0, |last| usize::from(*last));
    let mut places = places.iter().map(|place| usize::from(*place));
    let mut next = places.next();
    for at in shape.first..=last.min(shape.last - 1) {
        let [is_level, is_last] = shape.at(at);
        let is_there = next == Some(at);
        saying.flag(is_level, is_there);
        if is_there {
            next = places.next();
            saying.flag(is_last, next.is_none());
        }
    }
}

#[inline(always)]
fn write_size(saying: &mut Saying, size: u32, [is_more, by]: [usize; 2]) {
    saying.flag(is_more, size > 1);
    for _ in 2..size.min(FORESEEN + 1) {
        saying.flag(by, true);
    }
    if (2..=FORESEEN).contains(&size) {
        saying.flag(by, false);
    }
    if size > FORESEEN {
        let rest = size - FORESEEN;
        let width = rest.ilog2();
        saying.plain(width + 1, (2 << width) - 2);
        saying.plain(width, rest & ((1 << width) - 1));
    }
}
