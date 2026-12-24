use std::ops::Range;

use super::boxes::{Child, children, first, raise, read_time, read_u32, reduce, top, write_u32};
use super::retime::{clocks, header_field, track_timescale};

const LARGE_SIZE: u32 = 1;
const RATE_BYTES: usize = 4;

#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Delays(Vec<(u32, u64)>);

struct Held {
    track: u32,
    timescale: u32,
    movie: u32,
    ticks: u64,
}

impl Delays {
    pub(super) fn read(init: &[u8]) -> Self {
        let held = held_back(init);
        let least = held.iter().map(|held| held.ticks).min().unwrap_or(0);
        Self(held.iter().filter_map(|held| held.beyond(least)).collect())
    }

    pub(super) fn on(&self, track: u32) -> u64 {
        self.0
            .iter()
            .find(|(id, _)| *id == track)
            .map_or(0, |(_, ticks)| *ticks)
    }
}

impl Held {
    fn beyond(&self, least: u64) -> Option<(u32, u64)> {
        let movie_ticks = self.ticks.saturating_sub(least);
        let ticks = u128::from(movie_ticks) * u128::from(self.timescale) / u128::from(self.movie);
        let ticks = u64::try_from(ticks).ok()?;
        (ticks > 0).then_some((self.track, ticks))
    }
}

pub(super) fn undelayed(init: Vec<u8>) -> Vec<u8> {
    let tracks: Vec<u32> = held_back(&init).iter().map(|held| held.track).collect();
    tracks.into_iter().fold(init, without_opening)
}

pub(super) fn delayed(mut segment: Vec<u8>, delays: &Delays) -> Vec<u8> {
    if delays.0.is_empty() {
        return segment;
    }
    for (track, field) in clocks(&segment) {
        raise(&mut segment, field, delays.on(track));
    }
    segment
}

pub(super) fn opening_edit(init: &[u8], trak: &Child) -> Option<(u64, u64)> {
    let Some((_, elst)) = edit_list(init, trak) else {
        return Some((0, 0));
    };
    let version = elst.version(init);
    let (held, entry) = empty_opening(init, &elst)
        .map_or((0, elst.body + 8), |(held, empty)| (held, empty.end));
    let media = read_time(init, entry + edit_width(version), version)?;
    Some((held, media))
}

fn held_back(init: &[u8]) -> Vec<Held> {
    let Some(moov) = top(init, b"moov") else {
        return Vec::new();
    };
    let Some(movie) = movie_timescale(init, &moov) else {
        return Vec::new();
    };
    traks(init, &moov)
        .filter_map(|trak| {
            let (track, timescale) = track_timescale(init, &trak)?;
            let ticks = edit_list(init, &trak)
                .and_then(|(_, elst)| empty_opening(init, &elst))
                .map_or(0, |(held, _)| held);
            Some(Held {
                track,
                timescale,
                movie,
                ticks,
            })
        })
        .collect()
}

fn without_opening(mut init: Vec<u8>, track: u32) -> Vec<u8> {
    let Some((nest, entry)) = locate(&init, track) else {
        return init;
    };
    let [.., elst] = nest;
    let Some(count) = read_u32(&init, elst.body + 4) else {
        return init;
    };
    let removed = entry.len();
    init.drain(entry);
    write_u32(&mut init, elst.body + 4, count - 1);
    for parent in &nest {
        shrink(&mut init, parent, removed);
    }
    init
}

fn locate(init: &[u8], track: u32) -> Option<([Child; 4], Range<usize>)> {
    let moov = top(init, b"moov")?;
    let trak = traks(init, &moov)
        .find(|trak| track_timescale(init, trak).is_some_and(|(id, _)| id == track))?;
    let (edts, elst) = edit_list(init, &trak)?;
    let (_, entry) = empty_opening(init, &elst)?;
    Some(([moov, trak, edts, elst], entry))
}

fn empty_opening(init: &[u8], elst: &Child) -> Option<(u64, Range<usize>)> {
    let version = elst.version(init);
    let width = edit_width(version);
    let empty = if version == 1 {
        u64::MAX
    } else {
        u64::from(u32::MAX)
    };
    let at = elst.body + 8;
    let count = read_u32(init, elst.body + 4)?;
    let held = read_time(init, at, version)?;
    let media = read_time(init, at + width, version)?;
    (count >= 2 && media == empty).then_some((held, at..at + 2 * width + RATE_BYTES))
}

fn edit_width(version: u8) -> usize {
    if version == 1 { 8 } else { 4 }
}

fn edit_list(init: &[u8], trak: &Child) -> Option<(Child, Child)> {
    let edts = first(init, trak, b"edts")?;
    let elst = first(init, &edts, b"elst")?;
    Some((edts, elst))
}

pub(super) fn movie_timescale(init: &[u8], moov: &Child) -> Option<u32> {
    let mvhd = first(init, moov, b"mvhd")?;
    read_u32(init, mvhd.body + header_field(init, &mvhd)).filter(|timescale| *timescale > 0)
}

pub(super) fn traks<'a>(init: &'a [u8], moov: &Child) -> impl Iterator<Item = Child> + 'a {
    children(init, moov.inner()).filter(|child| &child.kind == b"trak")
}

fn shrink(buf: &mut [u8], parent: &Child, by: usize) {
    let field = match read_u32(buf, parent.start) {
        Some(LARGE_SIZE) => (parent.start + 8, 1),
        _ => (parent.start, 0),
    };
    reduce(buf, field, by);
}

#[cfg(test)]
pub(super) mod testing;

#[cfg(test)]
mod tests;
