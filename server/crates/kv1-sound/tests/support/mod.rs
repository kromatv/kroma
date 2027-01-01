use kv1_sound::{Stream, aac, dolby, dts, flac, opus, truehd};

/// Three tenths of a second of six tones, one in each channel of a room, or of
/// two in TrueHD. In HE-AAC it is two seconds of tones and noise, in five channels or in
/// one that is told to be two.
pub struct Track {
    pub name: &'static str,
    pub blocks: Vec<Vec<u8>>,
    pub stream: Stream,
}

const COUNT: usize = 9;

const FILES: [(&str, &[u8]); COUNT] = [
    ("AAC", include_bytes!("../sounds/aac.packets")),
    ("HE-AAC", include_bytes!("../sounds/he-aac.packets")),
    ("HE-AAC v2", include_bytes!("../sounds/he-aac-v2.packets")),
    ("AC-3", include_bytes!("../sounds/ac-3.packets")),
    ("E-AC-3", include_bytes!("../sounds/e-ac-3.packets")),
    ("DTS", include_bytes!("../sounds/dts.packets")),
    ("FLAC", include_bytes!("../sounds/flac.packets")),
    ("Opus", include_bytes!("../sounds/opus.packets")),
    ("TrueHD", include_bytes!("../sounds/truehd.packets")),
];

/// The same tones in every format that is read.
pub fn tracks() -> [Track; COUNT] {
    FILES.map(|(name, file)| track(name, file))
}

// What a reader is told before any block comes first, and is often nothing.
fn track(name: &'static str, file: &[u8]) -> Track {
    let mut blocks = Vec::new();
    let mut rest = file;
    while let Some((length, more)) = rest.split_first_chunk::<2>() {
        let (block, more) = more.split_at(u16::from_be_bytes(*length).into());
        blocks.push(block.to_vec());
        rest = more;
    }
    let told = blocks.remove(0);
    let first = &blocks[0];
    let stream = match name {
        "AAC" => aac::Stream::of(&told).map(Stream::Aac),
        "HE-AAC" | "HE-AAC v2" => aac::Stream::of(&told)
            .and_then(|stream| stream.told_by(blocks.iter()))
            .map(Stream::Aac),
        "DTS" => dts::Stream::of(first).map(Stream::Dts),
        "FLAC" => flac::Stream::of(&told).map(Stream::Flac),
        "Opus" => opus::Stream::of(&told, first).map(Stream::Opus),
        "TrueHD" => truehd::Stream::of(first).map(Stream::TrueHd),
        _ => dolby::Stream::of(first).map(Stream::Dolby),
    };
    let stream = stream.unwrap_or_else(|| panic!("{name} is not read"));
    Track {
        name,
        blocks,
        stream,
    }
}
