use super::super::retime::testing::{AUDIO, VIDEO, full, mp4};

pub(in crate::hls) const MOVIE_TIMESCALE: u32 = 1000;
pub(in crate::hls) const PICTURE_EDITS: [(u64, i64); 2] = [(83, -1), (0, 1328)];
pub(in crate::hls) const LATE_SOUND_EDITS: [(u64, i64); 2] = [(1071, -1), (0, 0)];

pub(in crate::hls) fn edits(version: u8, entries: &[(u64, i64)]) -> Vec<u8> {
    let count = u32::try_from(entries.len()).expect("a few edits");
    let body: Vec<u8> = entries
        .iter()
        .flat_map(|&(held, media)| [edit(version, held, media), vec![0, 1, 0, 0]].concat())
        .collect();
    mp4(
        b"edts",
        &full(
            b"elst",
            version,
            &[count.to_be_bytes().as_slice(), &body].concat(),
        ),
    )
}

fn edit(version: u8, held: u64, media: i64) -> Vec<u8> {
    match version {
        1 => [held.to_be_bytes(), media.to_be_bytes()].concat(),
        _ => {
            let held = u32::try_from(held).expect("a 32-bit duration");
            let media = i32::try_from(media).expect("a 32-bit media time");
            [held.to_be_bytes(), media.to_be_bytes()].concat()
        }
    }
}

pub(in crate::hls) fn trak((track, timescale): (u32, u32), edit_list: Vec<u8>) -> Vec<u8> {
    let tkhd = full(
        b"tkhd",
        0,
        &[[0; 8].as_slice(), &track.to_be_bytes(), &[0; 4]].concat(),
    );
    let mdhd = full(
        b"mdhd",
        0,
        &[[0; 8].as_slice(), &timescale.to_be_bytes(), &[0; 8]].concat(),
    );
    let shows = if track == VIDEO.0 { b"vide" } else { b"soun" };
    let hdlr = full(b"hdlr", 0, &[[0; 4].as_slice(), shows, &[0; 13]].concat());
    let mdia = mp4(b"mdia", &[mdhd, hdlr].concat());
    mp4(b"trak", &[tkhd, edit_list, mdia].concat())
}

pub(in crate::hls) fn movie(traks: &[Vec<u8>]) -> Vec<u8> {
    let mvhd = full(
        b"mvhd",
        0,
        &[[0; 8].as_slice(), &MOVIE_TIMESCALE.to_be_bytes(), &[0; 4]].concat(),
    );
    [
        mp4(b"ftyp", b"iso5\0\0\x02\0"),
        mp4(b"moov", &[mvhd, traks.concat()].concat()),
    ]
    .concat()
}

pub(in crate::hls) fn dubbed() -> Vec<u8> {
    movie(&[
        trak(VIDEO, edits(0, &PICTURE_EDITS)),
        trak(AUDIO, edits(0, &LATE_SOUND_EDITS)),
    ])
}
