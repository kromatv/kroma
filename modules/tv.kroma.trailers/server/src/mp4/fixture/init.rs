use super::{words, Spec};
use crate::mp4::body::{boxed, full_box};

const NORMAL_RATE: u32 = 0x0001_0000;

pub(super) fn init(spec: &Spec) -> Vec<u8> {
    let ftyp = boxed(b"ftyp", &[b"dash", &[0, 0, 0, 0], b"iso6", b"mp41"]);
    [ftyp, moov(spec)].concat()
}

fn moov(spec: &Spec) -> Vec<u8> {
    let head = [0, 0, spec.timescale, 0, NORMAL_RATE, 0x0100_0000];
    let mvhd = words(b"mvhd", (0, 0), &[&head[..], &[0; 17], &[2]].concat());
    let trex = words(b"trex", (0, 0), &[1, 1, 0, 0, 0]);
    boxed(b"moov", &[&mvhd, &boxed(b"mvex", &[&trex]), &trak(spec)])
}

fn trak(spec: &Spec) -> Vec<u8> {
    let picture = [1920 << 16, 1080 << 16];
    let tkhd = words(
        b"tkhd",
        (0, 3),
        &[&[0, 0, 1][..], &[0; 15], &picture].concat(),
    );
    let edts = spec.edit.map(edts).unwrap_or_default();
    boxed(b"trak", &[&tkhd, &edts, &mdia(spec)])
}

fn edts(media_time: i32) -> Vec<u8> {
    let entry = [1, 0, media_time.cast_unsigned(), NORMAL_RATE];
    boxed(b"edts", &[&words(b"elst", (0, 0), &entry)])
}

fn mdia(spec: &Spec) -> Vec<u8> {
    let mdhd = words(b"mdhd", (0, 0), &[0, 0, spec.timescale, 0, 0x55c4_0000]);
    let name = [&[0; 4][..], spec.handler, &[0; 12], b"fixture\0"].concat();
    let hdlr = full_box(b"hdlr", (0, 0), &name);
    boxed(b"mdia", &[&mdhd, &hdlr, &minf(spec)])
}

fn minf(spec: &Spec) -> Vec<u8> {
    let media_header = match spec.handler {
        b"vide" => words(b"vmhd", (0, 1), &[0; 2]),
        _ => words(b"smhd", (0, 0), &[0]),
    };
    let dref = [&1u32.to_be_bytes()[..], &words(b"url ", (0, 1), &[])].concat();
    let dinf = boxed(b"dinf", &[&full_box(b"dref", (0, 0), &dref)]);
    boxed(b"minf", &[&media_header, &dinf, &stbl(spec)])
}

fn stbl(spec: &Spec) -> Vec<u8> {
    let entry = boxed(spec.entry, &[&[0; 6], &[0, 1], &[0xaa; 8]]);
    let entries = [&1u32.to_be_bytes()[..], &entry].concat();
    let tables = [
        full_box(b"stsd", (0, 0), &entries),
        words(b"stts", (0, 0), &[0]),
        words(b"stsc", (0, 0), &[0]),
        words(b"stco", (0, 0), &[0]),
        words(b"stsz", (0, 0), &[0, 0]),
    ];
    boxed(b"stbl", &[&tables.concat()])
}
