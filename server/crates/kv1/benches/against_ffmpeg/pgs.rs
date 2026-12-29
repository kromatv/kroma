//! Subtitles to measure with: lines as SubRip, and the same as the pictures of a
//! Blu-ray.

const EVERY: u32 = 4;
const SHOWN: u32 = 3;
const TICKS: u32 = 90_000;
const SIZE: (u16, u16) = (900, 120);

pub fn lines(seconds: u32) -> String {
    let clock = |seconds: u32| {
        format!(
            "{:02}:{:02}:{:02},000",
            seconds / 3600,
            seconds / 60 % 60,
            seconds % 60
        )
    };
    let line = |nth: u32| {
        let from = nth * EVERY;
        format!(
            "{}\n{} --> {}\n<i>Line {nth}, said by one,</i>\nand answered by another.\n\n",
            nth + 1,
            clock(from),
            clock(from + SHOWN)
        )
    };
    (0..seconds / EVERY).map(line).collect()
}

pub fn pictures(seconds: u32) -> Vec<u8> {
    let shown = |nth: u32| {
        [
            set(nth * EVERY * TICKS, Some(nth)),
            set((nth * EVERY + SHOWN) * TICKS, None),
        ]
        .concat()
    };
    (0..seconds / EVERY).flat_map(shown).collect()
}

fn set(at: u32, shown: Option<u32>) -> Vec<u8> {
    let (width, height) = SIZE;
    let sizes = [1920u16.to_be_bytes(), 1080u16.to_be_bytes()].concat();
    let place = [
        &[0, 0, 0, 0][..],
        &500u16.to_be_bytes(),
        &900u16.to_be_bytes(),
    ]
    .concat();
    let state = [
        0x10,
        0,
        0,
        if shown.is_some() { 0x80 } else { 0 },
        0,
        0,
        u8::from(shown.is_some()),
    ];
    let mut set = segment(
        at,
        0x16,
        &[
            &sizes[..],
            &state,
            if shown.is_some() { &place } else { &[] },
        ]
        .concat(),
    );
    if let Some(nth) = shown {
        let tones = (1..=255u8).flat_map(|tone| [tone, tone, 128, 128, tone]);
        set.extend(segment(
            at,
            0x14,
            &[0, 0].into_iter().chain(tones).collect::<Vec<u8>>(),
        ));
        let rows = rows(nth);
        let len = (rows.len() as u32 + 4).to_be_bytes();
        let head = [
            &[0, 0, 0, 0xC0][..],
            &len[1..],
            &width.to_be_bytes(),
            &height.to_be_bytes(),
        ]
        .concat();
        set.extend(segment(at, 0x15, &[head, rows].concat()));
    }
    set.extend(segment(at, 0x80, &[]));
    set
}

// Strokes with soft edges, as letters have.
fn rows(nth: u32) -> Vec<u8> {
    let (width, height) = SIZE;
    let mut rows = Vec::new();
    for y in 0..u32::from(height) {
        for letter in 0..u32::from(width) / 30 {
            let stroke = 4 + ((letter * 7 + nth * 13 + y / 9) % 11) as u8;
            rows.extend([
                0,
                20 - stroke,
                60,
                130,
                220,
                0,
                0x80 | stroke,
                255,
                220,
                130,
                60,
                0,
                4,
            ]);
        }
        rows.extend([0, 0]);
    }
    rows
}

fn segment(at: u32, kind: u8, content: &[u8]) -> Vec<u8> {
    let len = (content.len() as u16).to_be_bytes();
    [
        &b"PG"[..],
        &at.to_be_bytes(),
        &[0; 4],
        &[kind],
        &len,
        content,
    ]
    .concat()
}
