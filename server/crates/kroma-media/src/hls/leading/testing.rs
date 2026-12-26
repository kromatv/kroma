use super::super::boxes::{children, read_u32, top};
use super::super::retime::testing::{full, mp4};
use super::{samples_of, tracks};

pub(in crate::hls) const MOOF_BASED: u32 = 0x02_0000;
pub(in crate::hls) const KEY: u32 = 0x0200_0000;
pub(in crate::hls) const NOT_KEY: u32 = 0x0101_0000;
pub(super) const PICTURE_BYTES: usize = 8;
const SOUND_BYTES: usize = 4;
const USUAL_DURATION: u32 = 0x00_0008;
const USUAL_FLAGS: u32 = 0x00_0020;
pub(in crate::hls) const SOUND_TICKS: u32 = 1024;
const SOUNDS: u8 = 3;

#[derive(Clone, Copy)]
pub(in crate::hls) struct Picture {
    duration: u32,
    offset: i32,
    key: bool,
}

pub(in crate::hls) const fn key(duration: u32, offset: i32) -> Picture {
    Picture {
        key: true,
        ..picture(duration, offset)
    }
}

pub(in crate::hls) const fn picture(duration: u32, offset: i32) -> Picture {
    Picture {
        duration,
        offset,
        key: false,
    }
}

#[derive(Debug, PartialEq)]
pub(in crate::hls) struct Shown {
    pub(in crate::hls) decoded: i64,
    pub(in crate::hls) presented: i64,
    pub(in crate::hls) payload: Vec<u8>,
}

pub(in crate::hls) fn fragment(version: u8, pictures: &[Picture]) -> Vec<u8> {
    let payloads: Vec<Vec<u8>> = (0..pictures.len()).map(picture_bytes).collect();
    carrying(version, pictures, &payloads)
}

pub(in crate::hls) fn carrying(version: u8, pictures: &[Picture], payloads: &[Vec<u8>]) -> Vec<u8> {
    let video = payloads.iter().map(Vec::len).sum::<usize>();
    let measured = moof(version, (pictures, payloads), (0, 0)).len() + 8;
    let moof = moof(version, (pictures, payloads), (measured, measured + video));
    let data: Vec<u8> = payloads
        .concat()
        .into_iter()
        .chain((0..SOUNDS).flat_map(sound_bytes))
        .collect();
    [mp4(b"styp", b"msdh\0\0\0\0"), moof, mp4(b"mdat", &data)].concat()
}

/// `pictures` the way ffmpeg writes them down where only the first is a keyframe.
pub(super) fn keyed_once(pictures: &[Picture]) -> Vec<u8> {
    let data: Vec<u8> = (0..pictures.len()).flat_map(picture_bytes).collect();
    let moof = |data: usize| {
        let usual: Vec<u8> = [1, NOT_KEY].into_iter().flat_map(u32::to_be_bytes).collect();
        let said = pictures.iter().flat_map(|picture| {
            let size = u32::try_from(PICTURE_BYTES).expect("a small picture");
            let offset = u32::from_be_bytes(picture.offset.to_be_bytes());
            [picture.duration, size, offset]
        });
        let count = u32::try_from(pictures.len()).expect("a few pictures");
        let entries: Vec<u8> = head(count, data)
            .chain([KEY])
            .chain(said)
            .flat_map(u32::to_be_bytes)
            .collect();
        let tfhd = flagged(b"tfhd", (0, MOOF_BASED | USUAL_FLAGS), &usual);
        let mfhd = full(b"mfhd", 0, &1u32.to_be_bytes());
        mp4(b"moof", &[mfhd, traf(tfhd, run(0, 0x0b05, &entries))].concat())
    };
    let at = moof(0).len() + 8;
    [mp4(b"styp", b"msdh\0\0\0\0"), moof(at), mp4(b"mdat", &data)].concat()
}

pub(in crate::hls) fn picture_bytes(index: usize) -> Vec<u8> {
    vec![u8::try_from(index + 1).expect("a small index"); PICTURE_BYTES]
}

pub(in crate::hls) fn sound_bytes(index: u8) -> Vec<u8> {
    vec![0xa0 + index; SOUND_BYTES]
}

pub(in crate::hls) fn shown(segment: &[u8]) -> Vec<Shown> {
    let moof = top(segment, b"moof").expect("a fragment");
    let video = tracks(segment, &moof).expect("readable tracks").remove(0);
    let version = video.trun.version(segment);
    let mut at = video.data;
    let mut decoded = 0;
    let mut shown = Vec::new();
    for sample in samples_of(segment, &video).expect("readable samples") {
        let end = at + usize::try_from(sample.size).expect("a small sample");
        shown.push(Shown {
            decoded,
            presented: sample.presented(decoded, version),
            payload: segment[at..end].to_vec(),
        });
        decoded += i64::from(sample.duration);
        at = end;
    }
    shown
}

pub(in crate::hls) fn sounds(segment: &[u8]) -> Vec<Vec<u8>> {
    let moof = top(segment, b"moof").expect("a fragment");
    let sound = tracks(segment, &moof).expect("readable tracks").remove(1);
    let count = read_u32(segment, sound.trun.body + 4).expect("a count");
    (0..usize::try_from(count).expect("a small count"))
        .map(|index| sound.data + index * SOUND_BYTES)
        .map(|at| segment[at..at + SOUND_BYTES].to_vec())
        .collect()
}

pub(in crate::hls) fn ends_where_its_boxes_end(segment: &[u8]) -> bool {
    children(segment, 0..segment.len())
        .last()
        .is_some_and(|last| last.inner().end == segment.len())
}

fn moof(version: u8, shown: (&[Picture], &[Vec<u8>]), (video, sound): (usize, usize)) -> Vec<u8> {
    let trafs = [
        traf(
            flagged(b"tfhd", (0, MOOF_BASED), &1u32.to_be_bytes()),
            run(version, 0x0f01, &video_entries(shown, video)),
        ),
        traf(sound_header(), run(0, 0x0601, &sound_entries(sound))),
    ];
    mp4(
        b"moof",
        &[full(b"mfhd", 0, &1u32.to_be_bytes()), trafs.concat()].concat(),
    )
}

fn video_entries((pictures, payloads): (&[Picture], &[Vec<u8>]), at: usize) -> Vec<u8> {
    let count = u32::try_from(pictures.len()).expect("a few pictures");
    let entries = pictures
        .iter()
        .zip(payloads)
        .flat_map(|(picture, payload)| {
            let flags = if picture.key { KEY } else { NOT_KEY };
            [
                picture.duration,
                u32::try_from(payload.len()).expect("a small picture"),
                flags,
                u32::from_be_bytes(picture.offset.to_be_bytes()),
            ]
        });
    head(count, at)
        .chain(entries)
        .flat_map(u32::to_be_bytes)
        .collect()
}

fn sound_entries(at: usize) -> Vec<u8> {
    let size = u32::try_from(SOUND_BYTES).expect("a small sound");
    let entries = (0..SOUNDS).flat_map(|_| [size, KEY]);
    head(u32::from(SOUNDS), at)
        .chain(entries)
        .flat_map(u32::to_be_bytes)
        .collect()
}

fn head(count: u32, at: usize) -> impl Iterator<Item = u32> {
    [count, u32::try_from(at).expect("a small offset")].into_iter()
}

fn sound_header() -> Vec<u8> {
    let fields: Vec<u8> = [2, SOUND_TICKS]
        .into_iter()
        .flat_map(u32::to_be_bytes)
        .collect();
    flagged(b"tfhd", (0, MOOF_BASED | USUAL_DURATION), &fields)
}

fn traf(tfhd: Vec<u8>, trun: Vec<u8>) -> Vec<u8> {
    mp4(
        b"traf",
        &[tfhd, full(b"tfdt", 1, &0u64.to_be_bytes()), trun].concat(),
    )
}

fn run(version: u8, flags: u32, fields: &[u8]) -> Vec<u8> {
    flagged(b"trun", (version, flags), fields)
}

pub(in crate::hls) fn flagged(kind: &[u8; 4], (version, flags): (u8, u32), fields: &[u8]) -> Vec<u8> {
    mp4(
        kind,
        &[[version].as_slice(), &flags.to_be_bytes()[1..], fields].concat(),
    )
}
