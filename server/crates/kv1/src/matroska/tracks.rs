use super::ebml::{child, children, float};
use super::ticks;
use crate::bytes::number;
use crate::fragment::Writer;
use crate::track::{Codec, Kind, NO_LANGUAGE, Track};

const PICTURE: u64 = 1;
const SOUND: u64 = 2;
const HEADERS_LEFT_OUT: u64 = 3;
const DOLBY_VISION: [&[u8; 4]; 3] = [b"dvcC", b"dvvC", b"dvwC"];
const CODECS: [(&str, Codec); 12] = [
    ("V_MPEG4/ISO/AVC", Codec::H264),
    ("V_MPEGH/ISO/HEVC", Codec::H265),
    ("V_AV1", Codec::Av1),
    ("V_VP9", Codec::Vp9),
    ("A_AAC", Codec::Aac),
    ("A_AC3", Codec::Ac3),
    ("A_EAC3", Codec::Eac3),
    ("A_DTS", Codec::Dts),
    ("A_TRUEHD", Codec::TrueHd),
    ("A_FLAC", Codec::Flac),
    ("A_OPUS", Codec::Opus),
    ("A_MPEG/L3", Codec::Mp3),
];

/// The tracks a `Tracks` element holds, on a clock of `scale` ticks a second.
pub(super) fn tracks(bytes: &[u8], scale: u32) -> Vec<Track> {
    children(bytes)
        .filter(|(id, _)| *id == 0xAE)
        .map(|(_, entry)| track(entry, scale))
        .collect()
}

fn track(entry: &[u8], scale: u32) -> Track {
    let value = |id| child(entry, id).map_or(0, number);
    let sound = child(entry, 0xE1).unwrap_or_default();
    let picture = child(entry, 0xE0).unwrap_or_default();
    let prefix = left_out(entry);
    Track {
        codec: prefix.as_ref().map_or(Codec::Other, |_| codec(entry)),
        kind: match value(0x83) {
            PICTURE => Kind::Picture,
            SOUND => Kind::Sound,
            _ => Kind::Neither,
        },
        config: child(entry, 0x63A2).unwrap_or_default().to_vec(),
        scale,
        size: (side(picture, 0xB0), side(picture, 0xBA)),
        described: described(entry, picture),
        rate: child(sound, 0xB5).map_or(8000, |rate| float(rate) as u32),
        channels: child(sound, 0x9F).map_or(1, |count| number(count) as u16),
        lasting: value(0x23_E383),
        late: ticks(value(0x56AA), scale),
        prefix: prefix.unwrap_or_default(),
        number: value(0xD7),
        language: language(entry),
        weight: None,
    }
}

// A track that says nothing is in English, by the format's own word.
fn language(entry: &[u8]) -> [u8; 3] {
    let Some(said) = child(entry, 0x22_B59C) else {
        return *b"eng";
    };
    match said.first_chunk() {
        Some(code) if code.iter().all(u8::is_ascii_lowercase) => *code,
        _ => NO_LANGUAGE,
    }
}

fn codec(entry: &[u8]) -> Codec {
    let named = child(entry, 0x86).unwrap_or_default().trim_ascii_end();
    let named = String::from_utf8_lossy(named);
    let named = named.trim_end_matches('\0');
    CODECS
        .iter()
        .find(|(name, _)| named == *name || named.strip_prefix(name).is_some_and(is_a_variety))
        .map_or(Codec::Other, |(_, codec)| *codec)
}

fn is_a_variety(rest: &str) -> bool {
    rest.starts_with('/')
}

fn side(picture: &[u8], id: u64) -> u16 {
    child(picture, id)
        .map(number)
        .and_then(|side| u16::try_from(side).ok())
        .unwrap_or(0)
}

// What the file leaves out at the start of every sample, or `None` where it
// changes its samples in a way nothing here undoes.
fn left_out(entry: &[u8]) -> Option<Vec<u8>> {
    let Some(encodings) = child(entry, 0x6D80) else {
        return Some(Vec::new());
    };
    let mut each = children(encodings).filter(|(id, _)| *id == 0x6240);
    let (_, encoding) = each.next()?;
    let packed = child(encoding, 0x5034)?;
    let is_plain = child(packed, 0x4254).map(number) == Some(HEADERS_LEFT_OUT);
    (is_plain && each.next().is_none()).then(|| child(packed, 0x4255).unwrap_or_default().to_vec())
}

fn described(entry: &[u8], picture: &[u8]) -> Vec<u8> {
    let mut boxes = Writer::default();
    if let Some(colour) = child(picture, 0x55B0) {
        colours(&mut boxes, colour);
        light(&mut boxes, colour);
        mastering(&mut boxes, child(colour, 0x55D0).unwrap_or_default());
    }
    for (_, mapping) in children(entry).filter(|(id, _)| *id == 0x41E4) {
        let kind = child(mapping, 0x41E7).map_or(0, number) as u32;
        let known = DOLBY_VISION
            .iter()
            .find(|name| kind.to_be_bytes() == ***name);
        if let Some((name, record)) = known.zip(child(mapping, 0x41ED)) {
            boxes.within(name, |boxes| boxes.bytes(record));
        }
    }
    boxes.into_bytes()
}

fn colours(boxes: &mut Writer, colour: &[u8]) {
    const UNSAID: u16 = 2;
    let value = |id| child(colour, id).map_or(UNSAID, |value| number(value) as u16);
    let (primaries, transfer, matrix) = (value(0x55BB), value(0x55BA), value(0x55B1));
    if [primaries, transfer, matrix] == [UNSAID; 3] {
        return;
    }
    let is_full = child(colour, 0x55B9).map(number) == Some(2);
    boxes.within(b"colr", |boxes| {
        boxes.bytes(b"nclx");
        [primaries, transfer, matrix]
            .iter()
            .for_each(|value| boxes.u16(*value));
        boxes.u8(u8::from(is_full) << 7);
    });
}

fn light(boxes: &mut Writer, colour: &[u8]) {
    let value = |id| child(colour, id).map(|value| number(value) as u16);
    if let Some((brightest, average)) = value(0x55BC).zip(value(0x55BD)) {
        boxes.within(b"clli", |boxes| {
            boxes.u16(brightest);
            boxes.u16(average);
        });
    }
}

// Green, blue, red, then white, each across then up, in the order the box has them.
fn mastering(boxes: &mut Writer, screen: &[u8]) {
    const POINTS: [u64; 8] = [
        0x55D3, 0x55D4, 0x55D5, 0x55D6, 0x55D1, 0x55D2, 0x55D7, 0x55D8,
    ];
    const LIGHTS: [u64; 2] = [0x55D9, 0x55DA];
    let value = |id: &u64, unit: f64| child(screen, *id).map(|value| float(value) * unit);
    let points: Option<Vec<f64>> = POINTS.iter().map(|id| value(id, 50_000.0)).collect();
    let lights: Option<Vec<f64>> = LIGHTS.iter().map(|id| value(id, 10_000.0)).collect();
    if let Some((points, lights)) = points.zip(lights) {
        boxes.within(b"mdcv", |boxes| {
            points
                .iter()
                .for_each(|point| boxes.u16(point.round() as u16));
            lights
                .iter()
                .for_each(|light| boxes.u32(light.round() as u32));
        });
    }
}

#[cfg(test)]
mod tests;
