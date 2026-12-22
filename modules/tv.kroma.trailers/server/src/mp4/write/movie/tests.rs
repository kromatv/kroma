use super::*;

use crate::mp4::boxes::{every, need};
use crate::mp4::fixture::{track, words};
use crate::mp4::layout::plan;

const DAY: u32 = 24 * 60 * 60;

fn lasting(days: usize) -> Track {
    let samples: Vec<(u64, u32, u32)> = (0..days).map(|day| (day as u64, 1, DAY)).collect();
    let mut track = track(1, &samples);
    (track.width, track.height) = (640, 360);
    track
}

fn written(tracks: Vec<Track>) -> Vec<u8> {
    let payload = Payload::of(plan(&tracks));
    moov(&tracks, &payload, 0)[8..].to_vec()
}

#[test]
fn a_duration_past_thirty_two_bits_makes_its_headers_long() {
    let versions = [49, 50].map(|days| {
        let moov = written(vec![lasting(days)]);
        let trak = need(&moov, b"trak").unwrap().body;
        let version = |buf: &[u8], kind| need(buf, kind).unwrap().body[0];
        (version(&moov, b"mvhd"), version(trak, b"tkhd"))
    });

    assert_eq!(versions, [(0, 0), (1, 1)]);
}

#[test]
fn a_long_movie_header_holds_its_whole_duration() {
    let moov = written(vec![lasting(50)]);

    let mvhd = need(&moov, b"mvhd").unwrap();
    let (version, _, mut reader) = mvhd.full().unwrap();
    reader.skip_times(version, 2).unwrap();
    assert_eq!(reader.u32().unwrap(), MOVIE_TIMESCALE);
    assert_eq!(reader.time(version).unwrap(), 50 * u64::from(DAY) * 1000);
}

#[test]
fn a_track_of_sound_has_a_volume_and_no_picture() {
    let mut sound = lasting(1);
    sound.media.handler = *b"soun";

    let moov = written(vec![lasting(1), sound]);

    let presentations: Vec<(u16, u32, u32)> = every(&moov, b"trak")
        .unwrap()
        .iter()
        .map(|trak| {
            let (_, _, mut reader) = need(trak.body, b"tkhd").unwrap().full().unwrap();
            reader.skip(20 + 8 + 4).unwrap();
            let volume = reader.u16().unwrap();
            reader.skip(2 + 36).unwrap();
            (volume, reader.u32().unwrap(), reader.u32().unwrap())
        })
        .collect();
    assert_eq!(presentations, [(0, 640, 360), (0x0100, 0, 0)]);
}

#[test]
fn the_next_track_id_is_free() {
    let moov = written(vec![lasting(1), lasting(1)]);

    let mvhd = need(&moov, b"mvhd").unwrap().body;

    assert_eq!(mvhd[mvhd.len() - 4..], 3u32.to_be_bytes());
}

#[test]
fn a_header_is_written_field_by_field_with_nothing_in_the_reserved_ones() {
    let mut track = lasting(1);
    track.media.language = 0x55c4;
    let day = DAY * 1000;

    let headers = [mvhd(u64::from(day), 2), tkhd(7, &track), mdhd(&track)];

    let mvhd = [
        &[0, 0, 1000, day, 0x0001_0000, 0x0100_0000, 0, 0][..],
        &MATRIX,
        &[0; 6],
        &[2],
    ];
    let tkhd = [&[0, 0, 7, 0, day, 0, 0, 0, 0][..], &MATRIX, &[640, 360]];
    let mdhd = [0, 0, 1, DAY, 0x55c4_0000];
    assert_eq!(headers[0], words(b"mvhd", (0, 0), &mvhd.concat()));
    assert_eq!(headers[1], words(b"tkhd", (0, 3), &tkhd.concat()));
    assert_eq!(headers[2], words(b"mdhd", (0, 0), &mdhd));
}

#[test]
fn a_track_too_long_for_its_own_timescale_gets_a_long_media_header() {
    let track = track(u32::MAX, &[(0, 1, u32::MAX), (1, 1, 1)]);

    let header = mdhd(&track);

    let fields = [0, 0, 0, 0, u32::MAX, 1, 0, 0];
    assert_eq!(header, words(b"mdhd", (1, 0), &fields));
}
