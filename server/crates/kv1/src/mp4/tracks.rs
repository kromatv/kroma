use crate::bytes::{believed, read_u16, read_u32, read_u64, rescaled};
use crate::fragment::Writer;
use crate::track::{Codec, Kind, NO_LANGUAGE, Track, Weight};

use super::boxes::{boxes, inside, whole};
use super::tables::Tables;

const PICTURE_ENTRY: usize = 78;
const SOUND_ENTRY: usize = 28;
const QUICKTIME_SOUND_ENTRY: usize = SOUND_ENTRY + 16;
const LATER_QUICKTIME_SOUND_ENTRY: usize = 64;
const DESCRIBED: [&[u8; 4]; 7] = [
    b"colr", b"pasp", b"mdcv", b"clli", b"dvcC", b"dvvC", b"dvwC",
];
// The kinds of sound that are no AAC, each with the box that says how it is decoded
// where it has one.
const SOUNDS: [SoundNamed; 4] = [
    (b"ac-3", Codec::Ac3, None),
    (b"ec-3", Codec::Eac3, None),
    (b"Opus", Codec::Opus, Some(b"dOps")),
    (b"fLaC", Codec::Flac, Some(b"dfLa")),
];
const NOTHING: &[u8] = &[];
const DECODER_CONFIG: u8 = 4;
const DECODER_SPECIFIC: u8 = 5;

type SoundNamed = (&'static [u8; 4], Codec, Option<&'static [u8; 4]>);

/// One track of a `moov` box, with every sample of it.
pub(super) struct Held {
    pub(super) track: Track,
    pub(super) tables: Tables,
}

/// `movie` is how many ticks of the whole film's clock make a second, which
/// the empty opening of a track is counted in.
pub(super) fn held(trak: &[u8], movie: u32) -> Option<Held> {
    let mdia = inside(trak, &[b"mdia"])?;
    let header = inside(mdia, &[b"mdhd"])?;
    let scale = scale(header)?;
    let stbl = inside(mdia, &[b"minf", b"stbl"])?;
    let track = described(inside(mdia, &[b"hdlr"])?, inside(stbl, &[b"stsd"])?)?;
    let tables = Tables::read(stbl, opening(trak, (movie, scale)))?;
    let weight = Some(Weight {
        samples: tables.sizes.len() as u64,
        bytes: tables.sizes.iter().map(|size| u64::from(*size)).sum(),
    });
    Some(Held {
        track: Track {
            scale,
            weight,
            language: language(header),
            ..track
        },
        tables,
    })
}

// What the first of its `entries` says of a track. `None` for one that is neither
// picture nor sound.
pub(super) fn described(handler: &[u8], entries: &[u8]) -> Option<Track> {
    let entry = boxes(entries, 8..entries.len()).next()?;
    let content = entries.get(entry.inside)?;
    match handler.get(8..12)? {
        b"vide" => picture(entry.kind, content),
        b"soun" => sound(entry.kind, content),
        _ => None,
    }
}

// Three letters of five bits, each told from the one before `a`.
fn language(header: &[u8]) -> [u8; 3] {
    let at = if header.first() == Some(&1) { 32 } else { 20 };
    let packed = read_u16(header, at).unwrap_or(0);
    let code = [10, 5, 0].map(|shift| (packed >> shift & 0x1F) as u8 + 0x60);
    if code.iter().all(u8::is_ascii_lowercase) {
        code
    } else {
        NO_LANGUAGE
    }
}

pub(super) fn scale(header: &[u8]) -> Option<u32> {
    let at = if header.first() == Some(&1) { 20 } else { 12 };
    read_u32(header, at).filter(|scale| *scale > 0)
}

// How far the first sample is from the start of the film, by the edit list: an
// empty edit holds it back, and what its first edit skips comes before it.
fn opening(trak: &[u8], (movie, scale): (u32, u32)) -> i64 {
    let Some(edits) = inside(trak, &[b"edts", b"elst"]) else {
        return 0;
    };
    let mut held_back = 0;
    for index in 0..read_u32(edits, 4).unwrap_or(0) as usize {
        match edit(edits, index) {
            Some((lasting, -1)) => held_back = believed(lasting.saturating_add(held_back)),
            Some((_, taken)) => {
                return rescaled(held_back, (movie, scale)) - believed(taken);
            }
            None => break,
        }
    }
    0
}

// How long an edit lasts, and what of the track it begins with.
fn edit(edits: &[u8], index: usize) -> Option<(i64, i64)> {
    if edits.first() == Some(&1) {
        let at = 8 + 20 * index;
        let taken = read_u64(edits, at + 8)?.cast_signed();
        return Some((read_u64(edits, at)?.cast_signed(), taken));
    }
    let at = 8 + 12 * index;
    let taken = read_u32(edits, at + 4)?.cast_signed();
    Some((i64::from(read_u32(edits, at)?), i64::from(taken)))
}

fn picture(kind: [u8; 4], entry: &[u8]) -> Option<Track> {
    let (codec, record): (_, &[u8; 4]) = match &kind {
        b"avc1" | b"avc3" => (Codec::H264, b"avcC"),
        b"hvc1" | b"hev1" | b"dvh1" | b"dvhe" => (Codec::H265, b"hvcC"),
        b"av01" => (Codec::Av1, b"av1C"),
        b"vp09" => (Codec::Vp9, b"vpcC"),
        _ => (Codec::Other, b"    "),
    };
    let held = entry.get(PICTURE_ENTRY..).unwrap_or_default();
    let mut described = Writer::default();
    for name in DESCRIBED {
        described.bytes(whole(held, name).unwrap_or_default());
    }
    Some(Track {
        codec,
        kind: Kind::Picture,
        config: inside(held, &[record]).unwrap_or_default().to_vec(),
        size: (read_u16(entry, 24)?, read_u16(entry, 26)?),
        described: described.into_bytes(),
        ..blank()
    })
}

// Sound that does not say how it is decoded is a track all the same: a film without it
// would be silent, and the tracks after it would each be taken for the one before.
fn sound(kind: [u8; 4], entry: &[u8]) -> Option<Track> {
    let (boxes_at, rate, channels) = match read_u16(entry, 8)? {
        2 => later_quicktime(entry)?,
        version => (
            if version == 1 { QUICKTIME_SOUND_ENTRY } else { SOUND_ENTRY },
            read_u32(entry, 24)? >> 16,
            read_u16(entry, 16)?,
        ),
    };
    let held = entry.get(boxes_at..).unwrap_or_default();
    let (codec, config) = coded(kind, held).unwrap_or((Codec::Other, NOTHING));
    Some(Track {
        codec,
        kind: Kind::Sound,
        config: config.to_vec(),
        channels,
        rate,
        ..blank()
    })
}

fn later_quicktime(entry: &[u8]) -> Option<(usize, u32, u16)> {
    let rate = f64::from_bits(read_u64(entry, 32)?);
    let channels = u16::try_from(read_u32(entry, 40)?).ok()?;
    Some((LATER_QUICKTIME_SOUND_ENTRY, rate as u32, channels))
}

fn coded(kind: [u8; 4], held: &[u8]) -> Option<(Codec, &[u8])> {
    if kind == *b"mp4a" {
        let config = aac(held)?;
        let is_other = config.is_empty();
        return Some((if is_other { Codec::Other } else { Codec::Aac }, config));
    }
    let Some((_, codec, record)) = SOUNDS.iter().find(|(name, ..)| **name == kind) else {
        return Some((Codec::Other, NOTHING));
    };
    let config = record.map_or(Some(NOTHING), |record| inside(held, &[record]));
    Some((*codec, config?))
}

pub(crate) fn blank() -> Track {
    Track {
        codec: Codec::Other,
        kind: Kind::Neither,
        config: Vec::new(),
        scale: 1,
        size: (0, 0),
        described: Vec::new(),
        rate: 0,
        channels: 0,
        lasting: 0,
        late: 0,
        prefix: Vec::new(),
        number: 0,
        language: NO_LANGUAGE,
        weight: None,
    }
}

// What tells an AAC decoder of its stream, out of the descriptors around it.
// Empty for sound of another kind under the same name, such as MP3.
fn aac(held: &[u8]) -> Option<&[u8]> {
    const MPEG_4: u8 = 0x40;
    let esds = inside(held, &[b"esds"]).or_else(|| inside(held, &[b"wave", b"esds"]));
    let decoder = decoder(descriptor(esds?.get(4..)?, 3)?)?;
    if *decoder.first()? != MPEG_4 {
        return Some(NOTHING);
    }
    descriptor(decoder.get(13..)?, DECODER_SPECIFIC)
}

fn decoder(stream: &[u8]) -> Option<&[u8]> {
    const LEANS_ON_ANOTHER: u8 = 0x80;
    let skipped = match stream.get(2)? & LEANS_ON_ANOTHER {
        0 => 3,
        _ => 5,
    };
    descriptor(stream.get(skipped..)?, DECODER_CONFIG)
}

fn descriptor(bytes: &[u8], tag: u8) -> Option<&[u8]> {
    const LONGEST_SIZE: usize = 4;
    let (found, rest) = bytes.split_first()?;
    let more = rest
        .iter()
        .take(LONGEST_SIZE)
        .take_while(|byte| **byte & 0x80 != 0);
    let digits = more.count() + 1;
    let size = rest
        .get(..digits)?
        .iter()
        .fold(0, |size, byte| size << 7 | usize::from(byte & 0x7F));
    let content = rest.get(digits..)?;
    (*found == tag).then(|| content.get(..size.min(content.len())))?
}

#[cfg(test)]
mod tests;
