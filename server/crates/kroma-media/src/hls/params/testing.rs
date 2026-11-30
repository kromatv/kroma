use super::super::retime::testing::{full, mp4};

pub(in crate::hls) const AUD: [u8; 2] = [0x09, 0xf0];

pub(in crate::hls) fn sps(tag: u8) -> Vec<u8> {
    vec![0x67, 0x64, 0x00, 0x28, 0x80, tag]
}

pub(in crate::hls) fn pps(tag: u8) -> Vec<u8> {
    vec![0x68, 0x80, tag]
}

pub(in crate::hls) fn marked(mut nal: Vec<u8>, mark: u8) -> Vec<u8> {
    nal[0] = (nal[0] & 0x9f) | (mark << 5);
    nal
}

pub(in crate::hls) fn idr(tag: u8) -> Vec<u8> {
    vec![0x65, 0x88, tag]
}

pub(in crate::hls) fn slice(tag: u8) -> Vec<u8> {
    vec![0x41, 0x9a, tag]
}

pub(in crate::hls) fn sample(nals: &[Vec<u8>]) -> Vec<u8> {
    nals.iter()
        .flat_map(|nal| {
            let size = u32::try_from(nal.len()).expect("a short unit");
            [size.to_be_bytes().as_slice(), nal].concat()
        })
        .collect()
}

pub(in crate::hls) fn init(sets: &[Vec<u8>]) -> Vec<u8> {
    let entry = mp4(
        b"avc1",
        &[vec![0; 78], mp4(b"avcC", &record(sets))].concat(),
    );
    let stsd = full(b"stsd", 0, &[1u32.to_be_bytes().to_vec(), entry].concat());
    let mdia = [b"stbl", b"minf", b"mdia"]
        .into_iter()
        .fold(stsd, |inner, kind| mp4(kind, &inner));
    let tkhd = full(
        b"tkhd",
        0,
        &[[0; 8].as_slice(), &1u32.to_be_bytes(), &[0; 4]].concat(),
    );
    let trak = mp4(b"trak", &[tkhd, mdia].concat());
    [mp4(b"ftyp", b"iso5\0\0\x02\0"), mp4(b"moov", &trak)].concat()
}

fn record(sets: &[Vec<u8>]) -> Vec<u8> {
    let (sequence, picture): (Vec<&Vec<u8>>, Vec<&Vec<u8>>) =
        sets.iter().partition(|nal| nal[0] & 0x1f == 7);
    let listed = |nals: &[&Vec<u8>]| -> Vec<u8> {
        let count = u8::try_from(nals.len()).expect("a few sets");
        let each = nals.iter().flat_map(|nal| {
            let size = u16::try_from(nal.len()).expect("a short set");
            [size.to_be_bytes().as_slice(), nal].concat()
        });
        [count].into_iter().chain(each).collect()
    };
    let mut sps = listed(&sequence);
    sps[0] |= 0xe0;
    [vec![1, 0x64, 0x00, 0x28, 0xff], sps, listed(&picture)].concat()
}
