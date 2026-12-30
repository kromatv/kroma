//! What tells the two kinds of film apart.

use kv1_shrink::Shrinker;

use super::WIDTH;

#[derive(Clone, Copy)]
pub enum Codec {
    H264,
    H265,
}

impl Codec {
    pub fn kind(self, unit: &[u8]) -> u8 {
        match self {
            Self::H264 => unit[0] & 0x1F,
            Self::H265 => unit[0] >> 1 & 0x3F,
        }
    }

    /// How close to a film coded as usual the worst of its smaller pictures may come, in
    /// decibels.
    pub fn farthest(self) -> f64 {
        match self {
            Self::H264 => 25.0,
            Self::H265 => 28.0,
        }
    }

    pub fn is_slice(self, unit: &[u8]) -> bool {
        match self {
            Self::H264 => (1..6).contains(&self.kind(unit)),
            Self::H265 => self.kind(unit) < 32,
        }
    }

    pub fn begins_one(self, unit: &[u8]) -> bool {
        self.kind(unit)
            == match self {
                Self::H264 => 9,
                Self::H265 => 35,
            }
    }

    pub fn shrinker(self, record: &[u8]) -> Option<Shrinker> {
        match self {
            Self::H264 => Shrinker::of_h264(record),
            Self::H265 => Shrinker::of_h265(record),
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::H264 => "h264",
            Self::H265 => "hevc",
        }
    }

    /// The record of a file whose pictures are decoded by the sets of `units`.
    pub fn record(self, units: &[&[u8]]) -> Vec<u8> {
        match self {
            Self::H264 => record_of_h264(units),
            Self::H265 => record_of_h265(units),
        }
    }
}

/// The units of the kind `wanted`, each once.
fn sets<'a>(codec: Codec, units: &[&'a [u8]], wanted: u8) -> Vec<&'a [u8]> {
    let mut sets: Vec<&[u8]> = Vec::new();
    for unit in units.iter().filter(|unit| codec.kind(unit) == wanted) {
        if !sets.contains(unit) {
            sets.push(unit);
        }
    }
    sets
}

fn add_sets(record: &mut Vec<u8>, sets: &[&[u8]]) {
    for set in sets {
        record.extend((set.len() as u16).to_be_bytes());
        record.extend_from_slice(set);
    }
}

fn record_of_h265(units: &[&[u8]]) -> Vec<u8> {
    const SETS: [u8; 3] = [32, 33, 34];
    let mut record = vec![0; 21];
    record.extend([WIDTH as u8 - 1, SETS.len() as u8]);
    for wanted in SETS {
        let sets = sets(Codec::H265, units, wanted);
        record.push(0x80 | wanted);
        record.extend((sets.len() as u16).to_be_bytes());
        add_sets(&mut record, &sets);
    }
    record
}

fn record_of_h264(units: &[&[u8]]) -> Vec<u8> {
    const AFTER: [u8; 4] = [0xFD, 0xF8, 0xF8, 0];
    let [films, pictures] = [7, 8].map(|wanted| sets(Codec::H264, units, wanted));
    let mut record = vec![1];
    record.extend_from_slice(&films[0][1..4]);
    record.extend([0xFC | (WIDTH as u8 - 1), 0xE0 | films.len() as u8]);
    add_sets(&mut record, &films);
    record.push(pictures.len() as u8);
    add_sets(&mut record, &pictures);
    record.extend(AFTER);
    record
}

/// The first `count` sets of `record`, and what comes after them.
fn some_sets(count: usize, mut record: &[u8]) -> (Vec<&[u8]>, &[u8]) {
    let mut sets = Vec::new();
    for _ in 0..count {
        let (len, after) = record.split_first_chunk().expect("a set");
        let (set, after) = after.split_at(u16::from_be_bytes(*len).into());
        sets.push(set);
        record = after;
    }
    (sets, record)
}

pub fn sets_of(codec: Codec, record: &[u8]) -> Vec<&[u8]> {
    let mut all = Vec::new();
    match codec {
        Codec::H264 => {
            let (films, rest) = some_sets((record[5] & 0x1F).into(), &record[6..]);
            let (pictures, _) = some_sets(rest[0].into(), &rest[1..]);
            all.extend(films.into_iter().chain(pictures));
        }
        Codec::H265 => {
            let mut rest = &record[23..];
            while let Some(([_, count @ ..], after)) = rest.split_first_chunk::<3>() {
                let (sets, after) = some_sets(u16::from_be_bytes(*count).into(), after);
                all.extend(sets);
                rest = after;
            }
        }
    }
    all
}
