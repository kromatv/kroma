use std::collections::BTreeMap;

use super::boxes::{Child, children, first, read_u32, top};
use super::retime::header_field;

const SPS: u8 = 7;
const PPS: u8 = 8;
const IDR: u8 = 5;
const DELIMITER: u8 = 9;
const SAMPLE_ENTRY: usize = 78;
const NAL_KIND: u8 = 0x1f;
const REF_IDC: u8 = 0x60;
const REF_IDC_SHIFT: u8 = 5;
const BETWEEN_IDRS: u8 = 1;
const IDR_STAMPS: [u8; 2] = [2, 3];

type Key = (u8, u32);

#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Sets {
    units: BTreeMap<Key, Vec<u8>>,
    last_idr_stamp: Option<u8>,
}

impl Sets {
    pub(super) fn carry(&mut self, access: &Access) {
        for nal in &access.sets {
            if let Some(key) = key_of(nal) {
                self.units.insert(key, trimmed(nal));
            }
        }
    }

    fn read(&mut self, record: &[u8], (mut at, count): (usize, u8)) -> Option<usize> {
        for _ in 0..count {
            let nal = sized(record, at)?;
            self.units.insert(key_of(nal)?, trimmed(nal));
            at += 2 + nal.len();
        }
        Some(at)
    }
}

pub(super) struct Config {
    pub(super) track: u32,
    length: usize,
    sets: Sets,
    declared_stamp: u8,
}

#[derive(Default)]
pub(super) struct Access<'a> {
    pub(super) keyframe: bool,
    pub(super) opening: usize,
    pub(super) picture_sets: Vec<usize>,
    pub(super) stamp: Option<u8>,
    own: Vec<Key>,
    sliced: bool,
    sets: Vec<&'a [u8]>,
}

impl Config {
    pub(super) fn read(init: &[u8]) -> Option<Config> {
        let moov = top(init, b"moov")?;
        children(init, moov.inner())
            .filter(|child| &child.kind == b"trak")
            .find_map(|trak| of_track(init, &trak))
    }

    pub(super) fn access<'a>(&self, sample: &'a [u8]) -> Access<'a> {
        let mut access = Access::default();
        for (at, nal) in nals(sample, self.length) {
            let kind = nal.first().map_or(0, |byte| byte & NAL_KIND);
            if kind == DELIMITER && at == 0 {
                access.opening = self.length + nal.len();
            }
            access.keyframe |= kind == IDR;
            access.sliced |= (1..=IDR).contains(&kind);
            if let Some(key) = key_of(nal) {
                access.own.extend((!access.sliced).then_some(key));
                access
                    .picture_sets
                    .extend((key.0 == PPS).then_some(at + self.length));
                access.sets.push(nal);
            }
        }
        access
    }

    pub(super) fn stamp(&self, carried: &mut Sets, access: &mut Access) {
        if carried.last_idr_stamp.is_none() && self.redefines(access) {
            carried.last_idr_stamp = Some(self.declared_stamp);
        }
        let Some(last) = carried.last_idr_stamp else {
            return;
        };
        let stamp = if access.keyframe {
            IDR_STAMPS[usize::from(last != IDR_STAMPS[1])]
        } else {
            BETWEEN_IDRS
        };
        if access.keyframe {
            carried.last_idr_stamp = Some(stamp);
        }
        access.stamp = Some(stamp);
    }

    fn redefines(&self, access: &Access) -> bool {
        access.sets.iter().any(|nal| {
            key_of(nal).is_some_and(|key| {
                key.0 == PPS
                    && self
                        .sets
                        .units
                        .get(&key)
                        .is_none_or(|declared| bare(declared) != bare(nal))
            })
        })
    }

    pub(super) fn restating(&self, carried: &Sets, access: &Access) -> Vec<u8> {
        self.sets
            .units
            .iter()
            .filter(|(key, _)| !access.own.contains(key))
            .filter_map(|(key, declared)| {
                let set = stamped(carried.units.get(key).unwrap_or(declared), access.stamp);
                (set != *declared).then_some(set)
            })
            .flat_map(|set| self.prefixed(&set))
            .collect()
    }

    fn prefixed(&self, nal: &[u8]) -> Vec<u8> {
        let size = u64::try_from(nal.len()).unwrap_or(u64::MAX);
        let fits = size >> (8 * self.length) == 0;
        let prefix = &size.to_be_bytes()[8 - self.length..];
        if fits {
            [prefix, nal].concat()
        } else {
            Vec::new()
        }
    }
}

fn of_track(init: &[u8], trak: &Child) -> Option<Config> {
    let tkhd = first(init, trak, b"tkhd")?;
    let track = read_u32(init, tkhd.body + header_field(init, &tkhd))?;
    record(init.get(avcc(init, trak)?.inner())?, track)
}

fn avcc(init: &[u8], trak: &Child) -> Option<Child> {
    let stsd = [b"mdia", b"minf", b"stbl", b"stsd"]
        .into_iter()
        .try_fold(*trak, |parent, kind| first(init, &parent, kind))?;
    let avc1 =
        children(init, stsd.body + 8..stsd.inner().end).find(|entry| &entry.kind == b"avc1")?;
    children(init, avc1.body + SAMPLE_ENTRY..avc1.inner().end).find(|child| &child.kind == b"avcC")
}

fn record(avcc: &[u8], track: u32) -> Option<Config> {
    let mut sets = Sets::default();
    let at = sets.read(avcc, (6, avcc.get(5)? & NAL_KIND))?;
    sets.read(avcc, (at + 1, *avcc.get(at)?))?;
    let declared_stamp = sets
        .units
        .iter()
        .find(|(key, _)| key.0 == PPS)
        .and_then(|(_, nal)| nal.first())
        .map_or(IDR_STAMPS[1], |header| (header & REF_IDC) >> REF_IDC_SHIFT);
    Some(Config {
        track,
        length: usize::from(avcc.get(4)? & 3) + 1,
        sets,
        declared_stamp,
    })
}

pub(super) fn with_ref_idc(header: u8, stamp: u8) -> u8 {
    (header & !REF_IDC) | (stamp << REF_IDC_SHIFT)
}

fn stamped(nal: &[u8], stamp: Option<u8>) -> Vec<u8> {
    let mut nal = nal.to_vec();
    let picture = nal.first().is_some_and(|header| header & NAL_KIND == PPS);
    if let (Some(stamp), Some(header)) = (stamp.filter(|_| picture), nal.first_mut()) {
        *header = with_ref_idc(*header, stamp);
    }
    nal
}

fn bare(nal: &[u8]) -> Vec<u8> {
    let mut nal = trimmed(nal);
    if let Some(header) = nal.first_mut() {
        *header &= !REF_IDC;
    }
    nal
}

fn sized(record: &[u8], at: usize) -> Option<&[u8]> {
    let size = usize::from(u16::from_be_bytes(record.get(at..at + 2)?.try_into().ok()?));
    record.get(at + 2..(at + 2).checked_add(size)?)
}

fn nals(sample: &[u8], length: usize) -> impl Iterator<Item = (usize, &[u8])> {
    let mut at = 0usize;
    std::iter::from_fn(move || {
        let size = sample
            .get(at..at.checked_add(length)?)?
            .iter()
            .fold(0, |size, byte| (size << 8) | usize::from(*byte));
        let body = at + length;
        let nal = sample.get(body..body.checked_add(size)?)?;
        let found = (at, nal);
        at = body + size;
        Some(found)
    })
}

fn trimmed(nal: &[u8]) -> Vec<u8> {
    let end = nal
        .iter()
        .rposition(|byte| *byte != 0)
        .map_or(0, |last| last + 1);
    nal[..end].to_vec()
}

fn key_of(nal: &[u8]) -> Option<Key> {
    let kind = nal.first()? & NAL_KIND;
    let id_at = match kind {
        SPS => 4,
        PPS => 1,
        _ => return None,
    };
    Some((kind, golomb(nal.get(id_at..)?)?))
}

fn golomb(rbsp: &[u8]) -> Option<u32> {
    let mut bits =
        unescaped(rbsp).flat_map(|byte| (0..8).rev().map(move |shift| (byte >> shift) & 1));
    let zeros = bits.by_ref().take_while(|bit| *bit == 0).take(32).count();
    let rest: Vec<u8> = bits.take(zeros).collect();
    (zeros < 32 && rest.len() == zeros).then(|| {
        let value = rest
            .iter()
            .fold(0u64, |value, bit| (value << 1) | u64::from(*bit));
        u32::try_from((1u64 << zeros) - 1 + value).unwrap_or(u32::MAX)
    })
}

fn unescaped(bytes: &[u8]) -> impl Iterator<Item = u8> + '_ {
    let mut zeros = 0;
    bytes.iter().copied().filter(move |&byte| {
        let escape = zeros >= 2 && byte == 3;
        zeros = if byte == 0 { zeros + 1 } else { 0 };
        !escape
    })
}

#[cfg(test)]
pub(super) mod testing;

#[cfg(test)]
mod tests;
