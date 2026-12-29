use std::io::Read;

use flate2::read::ZlibDecoder;

use super::super::ebml::{child, children, element};
use super::block_of;
use super::places::Place;
use crate::bytes::number;

const SUBTITLE: u64 = 0x11;
const ZLIB: u64 = 0;
const HEADERS_LEFT_OUT: u64 = 3;
const LARGEST: u64 = 32 << 20;
const LASTING: u64 = 0x9B;
// What an encoding is of: each block, and the configuration of the track.
const OF_BLOCKS: u64 = 1;
const OF_THE_CONFIG: u64 = 2;

/// A track of subtitles, as the file tells of it.
pub(super) struct Entry {
    pub(super) number: u64,
    pub(super) codec: String,
    pub(super) config: Vec<u8>,
    /// `None` where its blocks are packed in a way nothing here undoes.
    pub(super) packed: Option<Packed>,
    pub(super) places: Vec<Place>,
}

pub(super) enum Packed {
    /// Each leaves these bytes out at its start.
    Without(Vec<u8>),
    Zlib,
}

/// What a block holds, with its times in ticks of the file.
pub(super) struct Made {
    pub(super) time: i64,
    pub(super) lasting: Option<u64>,
    pub(super) bytes: Vec<u8>,
}

pub(super) fn entries(tracks: &[u8]) -> Vec<Entry> {
    children(tracks)
        .filter(|(id, entry)| *id == 0xAE && child(entry, 0x83).map(number) == Some(SUBTITLE))
        .map(|(_, entry)| told(entry))
        .collect()
}

fn told(entry: &[u8]) -> Entry {
    let codec = child(entry, 0x86).unwrap_or_default();
    let codec = String::from_utf8_lossy(codec)
        .trim_end_matches(['\0', ' '])
        .to_owned();
    let config = child(entry, 0x63A2).unwrap_or_default();
    let (packed, of) = packed(entry);
    let config = match &packed {
        Some(packed) if of & OF_THE_CONFIG != 0 => packed.undone(config).unwrap_or_default(),
        _ => config.to_vec(),
    };
    Entry {
        number: child(entry, 0xD7).map_or(0, number),
        codec,
        config,
        packed: match packed {
            Some(_) if of & OF_BLOCKS == 0 => Some(Packed::Without(Vec::new())),
            packed => packed,
        },
        places: Vec::new(),
    }
}

fn packed(entry: &[u8]) -> (Option<Packed>, u64) {
    let Some(encodings) = child(entry, 0x6D80) else {
        return (Some(Packed::Without(Vec::new())), OF_BLOCKS);
    };
    let mut each = children(encodings).filter(|(id, _)| *id == 0x6240);
    let (Some((_, encoding)), None) = (each.next(), each.next()) else {
        return (None, OF_BLOCKS);
    };
    let of = child(encoding, 0x5032).map_or(OF_BLOCKS, number);
    let packing = child(encoding, 0x5034);
    let way = packing.map(|packing| child(packing, 0x4254).map_or(ZLIB, number));
    let packed = match (way, packing) {
        (Some(ZLIB), _) => Some(Packed::Zlib),
        (Some(HEADERS_LEFT_OUT), Some(packing)) => Some(Packed::Without(
            child(packing, 0x4255).unwrap_or_default().to_vec(),
        )),
        _ => None,
    };
    (packed, of)
}

impl Packed {
    fn undone(&self, held: &[u8]) -> Option<Vec<u8>> {
        match self {
            Self::Without(start) => Some([start, held].concat()),
            Self::Zlib => {
                let mut bytes = Vec::with_capacity(held.len() * 4);
                ZlibDecoder::new(held)
                    .take(LARGEST)
                    .read_to_end(&mut bytes)
                    .ok()?;
                Some(bytes)
            }
        }
    }
}

impl Entry {
    /// What `group`, shown at `time`, holds, or `None` where it is not one of this
    /// track.
    pub(super) fn caption(&self, group: &[u8], time: i64) -> Option<Made> {
        let block = block_of(group, self.number)?;
        let bytes = self
            .packed
            .as_ref()?
            .undone(group.get(block.at..block.end)?)?;
        let whole = element(group, 0)?;
        let inside = group.get(whole.body..whole.end().min(group.len()))?;
        let is_grouped = whole.id == super::super::blocks::BLOCK_GROUP;
        let lasting = is_grouped
            .then(|| child(inside, LASTING).map(number))
            .flatten();
        Some(Made {
            time,
            lasting,
            bytes,
        })
    }
}
