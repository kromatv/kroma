mod init;

use std::fs::File;

use kroma::testing::{temp_dir, TempDir};

use super::body::{boxed, full_box};
use super::boxes::Kind;
use super::track::{Media, Sample, Track};
use init::init;

pub(crate) struct Fixture {
    pub(crate) bytes: Vec<u8>,
    pub(crate) samples: Vec<Vec<u8>>,
}

pub(crate) fn write_temp(name: &str, bytes: &[u8]) -> (TempDir, File) {
    let dir = temp_dir("trailers-mp4");
    let path = dir.path().join(name);
    std::fs::write(&path, bytes).unwrap();
    let file = File::open(&path).unwrap();
    (dir, file)
}

struct Spec {
    handler: &'static [u8; 4],
    timescale: u32,
    entry: &'static [u8; 4],
    tfhd_flags: u32,
    tfhd_duration: u32,
    trun_flags: u32,
    edit: Option<i32>,
    fragments: Vec<Vec<(Vec<u8>, u32, i32)>>,
}

pub(crate) fn track(timescale: u32, samples: &[(u64, u32, u32)]) -> Track {
    Track {
        id: 1,
        width: 0,
        height: 0,
        movie_timescale: timescale,
        edits: Vec::new(),
        media: Media {
            timescale,
            language: 0,
            handler: *b"vide",
            hdlr: Vec::new(),
            media_header: Vec::new(),
            dinf: Vec::new(),
            stsd: Vec::new(),
        },
        start: 0,
        samples: samples
            .iter()
            .map(|(offset, size, duration)| Sample {
                offset: *offset,
                size: *size,
                duration: *duration,
                cto: 0,
                sync: true,
            })
            .collect(),
    }
}

pub(crate) fn words(kind: &Kind, (version, flags): (u8, u32), fields: &[u32]) -> Vec<u8> {
    let body: Vec<u8> = fields
        .iter()
        .flat_map(|field| field.to_be_bytes())
        .collect();
    full_box(kind, (version, flags), &body)
}

pub(crate) fn video_init() -> Vec<u8> {
    init(&video_spec())
}

pub(crate) fn video_fragments() -> Fixture {
    build(video_spec())
}

fn video_spec() -> Spec {
    Spec {
        handler: b"vide",
        timescale: 24000,
        entry: b"avc1",
        tfhd_flags: 0x0002_000a,
        tfhd_duration: 1001,
        trun_flags: 0xe01,
        edit: Some(1001),
        fragments: vec![
            vec![
                (vec![1; 40], 0x0200_0000, 2002),
                (vec![2; 9], 0x0101_0000, 0),
                (vec![3; 12], 0x0101_0000, 1001),
            ],
            vec![
                (vec![4; 33], 0x0200_0000, 2002),
                (vec![5; 7], 0x0101_0000, 0),
                (vec![6; 5], 0x0101_0000, 1001),
            ],
        ],
    }
}

pub(crate) fn audio_fragments() -> Fixture {
    build(Spec {
        handler: b"soun",
        timescale: 44100,
        entry: b"mp4a",
        tfhd_flags: 0x0002_002a,
        tfhd_duration: 1024,
        trun_flags: 0x201,
        edit: None,
        fragments: vec![
            unflagged(&[(7, 6), (8, 8), (9, 4), (10, 6)]),
            unflagged(&[(11, 5), (12, 7), (13, 6), (14, 3)]),
        ],
    })
}

fn unflagged(samples: &[(u8, usize)]) -> Vec<(Vec<u8>, u32, i32)> {
    samples
        .iter()
        .map(|&(byte, len)| (vec![byte; len], 0, 0))
        .collect()
}

fn build(spec: Spec) -> Fixture {
    let mut bytes = init(&spec);
    bytes.extend(boxed(b"sidx", &[&[0; 12]]));
    for (index, fragment) in spec.fragments.iter().enumerate() {
        let data_offset = moof(&spec, index, 0).len() as u32 + 8;
        bytes.extend(moof(&spec, index, data_offset));
        let payload: Vec<&[u8]> = fragment.iter().map(|(sample, _, _)| &sample[..]).collect();
        bytes.extend(boxed(b"mdat", &payload));
    }
    let samples = spec.fragments.into_iter().flatten();
    Fixture {
        bytes,
        samples: samples.map(|(sample, _, _)| sample).collect(),
    }
}

fn moof(spec: &Spec, index: usize, data_offset: u32) -> Vec<u8> {
    let earlier: usize = spec.fragments[..index].iter().map(Vec::len).sum();
    let decode = spec.tfhd_duration * earlier as u32;
    let mut defaults = vec![1, 1, spec.tfhd_duration];
    if spec.tfhd_flags & 0x20 != 0 {
        defaults.push(0);
    }
    let traf = [
        words(b"tfhd", (0, spec.tfhd_flags), &defaults),
        words(b"tfdt", (1, 0), &[0, decode]),
        trun(spec, index, data_offset),
    ];
    let mfhd = words(b"mfhd", (0, 0), &[index as u32 + 1]);
    boxed(b"moof", &[&mfhd, &boxed(b"traf", &[&traf.concat()])])
}

fn trun(spec: &Spec, index: usize, data_offset: u32) -> Vec<u8> {
    let fragment = &spec.fragments[index];
    let mut fields = vec![fragment.len() as u32, data_offset];
    for (bytes, flags, cto) in fragment {
        fields.push(bytes.len() as u32);
        if spec.trun_flags & 0x400 != 0 {
            fields.push(*flags);
        }
        if spec.trun_flags & 0x800 != 0 {
            fields.push(cto.cast_unsigned());
        }
    }
    words(b"trun", (0, spec.trun_flags), &fields)
}
