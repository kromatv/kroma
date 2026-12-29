use std::num::NonZeroU32;

use super::super::boxes::{Child, children, first, read_u32, top};
use super::super::delay::{movie_timescale, opening_edit, traks};
use super::super::fragment::first_offset;
use super::super::naming::seg_name;
use super::super::shelf::Shelf;
use super::super::retime::{decode_times, opening_of, track_timescale};

const MICROSECONDS: f64 = 1e6;
const PICTURE: u32 = u32::from_be_bytes(*b"vide");

struct Picture {
    track: u32,
    timescale: u32,
    held: u64,
    media: u64,
}

impl Picture {
    fn read(init: &[u8]) -> Option<Self> {
        let moov = top(init, b"moov")?;
        let trak = traks(init, &moov).find(|trak| shows_pictures(init, trak))?;
        let (track, timescale) = track_timescale(init, &trak)?;
        let (held, media) = opening_edit(init, &trak)?;
        Some(Self {
            track,
            timescale,
            held: rescaled(held, timescale, movie_timescale(init, &moov)?),
            media,
        })
    }

    fn seconds(&self, shown: i64) -> Option<f64> {
        let ticks = shown
            .checked_add_unsigned(self.held)?
            .checked_sub_unsigned(self.media)?;
        let secs = ticks as f64 / f64::from(self.timescale);
        (secs >= 0.0).then(|| (secs * MICROSECONDS).round() / MICROSECONDS)
    }
}

pub(super) async fn first_shown(shelf: &Shelf) -> Option<f64> {
    let (init, segment) = opening_of(shelf, &seg_name(0)).await?;
    begins(&init, &segment)
}

fn begins(init: &[u8], segment: &[u8]) -> Option<f64> {
    let picture = Picture::read(init)?;
    let shown = decoded(segment, picture.track)?.checked_add(offset(segment, picture.track)?)?;
    picture.seconds(shown)
}

fn decoded(segment: &[u8], track: u32) -> Option<i64> {
    let (_, ticks) = decode_times(segment)?
        .into_iter()
        .find(|(id, _)| *id == track)?;
    i64::try_from(ticks).ok()
}

fn offset(segment: &[u8], track: u32) -> Option<i64> {
    let moof = top(segment, b"moof")?;
    let traf = children(segment, moof.inner())
        .filter(|child| &child.kind == b"traf")
        .find(|traf| carries(segment, traf, track))?;
    first_offset(segment, &first(segment, &traf, b"trun")?)
}

fn carries(segment: &[u8], traf: &Child, track: u32) -> bool {
    first(segment, traf, b"tfhd").and_then(|tfhd| read_u32(segment, tfhd.body + 4)) == Some(track)
}

fn shows_pictures(init: &[u8], trak: &Child) -> bool {
    first(init, trak, b"mdia")
        .and_then(|mdia| first(init, &mdia, b"hdlr"))
        .and_then(|hdlr| read_u32(init, hdlr.body + 8))
        == Some(PICTURE)
}

fn rescaled(ticks: u64, to: u32, from: NonZeroU32) -> u64 {
    let (to, from) = (u128::from(to), u128::from(from.get()));
    u64::try_from((u128::from(ticks) * to + from / 2) / from).unwrap_or(u64::MAX)
}

#[cfg(test)]
mod tests;
