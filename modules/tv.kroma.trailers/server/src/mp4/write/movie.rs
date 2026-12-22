use super::edits::edts;
use super::payload::{Payload, Placed};
use super::tables::stbl;
use crate::mp4::body::{boxed, full_box, time_version, Body};
use crate::mp4::track::{longest, Track, MOVIE_TIMESCALE};

const MATRIX: [u32; 9] = [0x0001_0000, 0, 0, 0, 0x0001_0000, 0, 0, 0, 0x4000_0000];

pub(super) fn moov(tracks: &[Track], payload: &Payload, start: u64) -> Vec<u8> {
    let mut parts = vec![mvhd(longest(tracks), tracks.len() as u32 + 1)];
    for (index, track) in tracks.iter().enumerate() {
        parts.push(trak(index as u32 + 1, track, &payload.placed(index, start)));
    }
    boxed(b"moov", &[&parts.concat()])
}

fn mvhd(duration: u64, next_track: u32) -> Vec<u8> {
    let version = time_version(duration);
    let mut body = Body::default();
    body.time(version, 0)
        .time(version, 0)
        .u32(MOVIE_TIMESCALE)
        .time(version, duration)
        .u32(0x0001_0000)
        .u16(0x0100)
        .zeros(10);
    matrix(&mut body);
    body.zeros(24).u32(next_track);
    full_box(b"mvhd", (version, 0), &body.0)
}

fn matrix(body: &mut Body) {
    for value in MATRIX {
        body.u32(value);
    }
}

fn trak(id: u32, track: &Track, placed: &Placed) -> Vec<u8> {
    let edts = edts(track).unwrap_or_default();
    boxed(b"trak", &[&tkhd(id, track), &edts, &mdia(track, placed)])
}

fn tkhd(id: u32, track: &Track) -> Vec<u8> {
    let duration = track.movie_duration();
    let version = time_version(duration);
    let (volume, width, height) = match &track.media.handler {
        b"soun" => (0x0100, 0, 0),
        _ => (0, track.width, track.height),
    };
    let mut body = Body::default();
    body.time(version, 0)
        .time(version, 0)
        .u32(id)
        .u32(0)
        .time(version, duration)
        .zeros(8)
        .u16(0)
        .u16(0)
        .u16(volume)
        .u16(0);
    matrix(&mut body);
    body.u32(width).u32(height);
    full_box(b"tkhd", (version, 3), &body.0)
}

fn mdia(track: &Track, placed: &Placed) -> Vec<u8> {
    let media = &track.media;
    let minf = boxed(
        b"minf",
        &[&media.media_header, &media.dinf, &stbl(track, placed)],
    );
    boxed(b"mdia", &[&mdhd(track), &media.hdlr, &minf])
}

fn mdhd(track: &Track) -> Vec<u8> {
    let duration = track.duration();
    let version = time_version(duration);
    let mut body = Body::default();
    body.time(version, 0)
        .time(version, 0)
        .u32(track.media.timescale)
        .time(version, duration)
        .u16(track.media.language)
        .u16(0);
    full_box(b"mdhd", (version, 0), &body.0)
}

#[cfg(test)]
mod tests;
