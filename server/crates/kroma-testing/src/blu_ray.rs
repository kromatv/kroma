use std::path::{Path, PathBuf};
use std::process::Command;

const CLOCK: u32 = 90_000;
const PALETTE: &[u8] = &[0, 0, 1, 235, 128, 128, 255];
const WINDOW: &[u8] = &[1, 0, 3, 188, 3, 132, 0, 4, 0, 2];
// Two lines of four white pixels.
const PICTURE: &[u8] = &[
    0, 0, 0, 0xC0, 0, 0, 16, 0, 4, 0, 2, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 0, 0,
];

/// Seventy seconds of colour bars at `<dir>/blu-ray.mkv` with the subtitles of a
/// Blu-ray: a white picture of 4 by 2 pixels at (956, 900) of a frame of 1920 by
/// 1080, from the first second to the third and from second 65 on. The index comes first.
pub fn blu_ray(dir: &Path) -> PathBuf {
    let (sup, at) = (dir.join("lines.sup"), dir.join("blu-ray.mkv"));
    let lines = [shown(1, 0), cleared(3, 1), shown(65, 2)].concat();
    std::fs::write(&sup, lines).expect("write the fixture subtitles");
    let status = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y", "-copyts"])
        .args(["-f", "lavfi", "-i", "testsrc=size=96x54:rate=5:duration=70"])
        .arg("-i")
        .arg(&sup)
        .args(["-map", "0", "-map", "1", "-c:v", "libx264", "-c:s", "copy"])
        .args(["-cues_to_front", "1"])
        .arg(&at)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture film");
    at
}

fn shown(second: u32, nth: u8) -> Vec<u8> {
    let placed = [0, 0, 0, 0, 3, 188, 3, 132];
    let said = [&screen(nth, 0x80)[..], &[1], &placed].concat();
    let segments = [
        (0x16, &said[..]),
        (0x17, WINDOW),
        (0x14, PALETTE),
        (0x15, PICTURE),
        (0x80, &[]),
    ];
    segments
        .iter()
        .flat_map(|(kind, body)| segment(second, *kind, body))
        .collect()
}

fn cleared(second: u32, nth: u8) -> Vec<u8> {
    let said = [&screen(nth, 0)[..], &[0]].concat();
    [
        segment(second, 0x16, &said),
        segment(second, 0x17, WINDOW),
        segment(second, 0x80, &[]),
    ]
    .concat()
}

fn screen(nth: u8, state: u8) -> [u8; 10] {
    [7, 128, 4, 56, 0x10, 0, nth, state, 0, 0]
}

fn segment(second: u32, kind: u8, body: &[u8]) -> Vec<u8> {
    let length = u16::try_from(body.len()).expect("a short segment");
    let time = (second * CLOCK).to_be_bytes();
    [
        b"PG",
        &time[..],
        &[0; 4],
        &[kind],
        &length.to_be_bytes(),
        body,
    ]
    .concat()
}
