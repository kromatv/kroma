use std::collections::BTreeMap;

use super::boxes::{Child, children, first, read_u32, top};
use super::retime::header_field;

const SPS: u8 = 7;
const PPS: u8 = 8;
const IDR: u8 = 5;
const DELIMITER: u8 = 9;
const SAMPLE_ENTRY: usize = 78;
const NAL_KIND: u8 = 0x1f;

type Key = (u8, u32);

#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Sets(BTreeMap<Key, Vec<u8>>);

impl Sets {
    pub(super) fn carry(&mut self, access: &Access) {
        for nal in &access.sets {
            if let Some(key) = key_of(nal) {
                self.0.insert(key, trimmed(nal));
            }
        }
    }

    fn read(&mut self, record: &[u8], (mut at, count): (usize, u8)) -> Option<usize> {
        for _ in 0..count {
            let nal = sized(record, at)?;
            self.0.insert(key_of(nal)?, trimmed(nal));
            at += 2 + nal.len();
        }
        Some(at)
    }
}

pub(super) struct Config {
    pub(super) track: u32,
    length: usize,
    sets: Sets,
}

#[derive(Default)]
pub(super) struct Access<'a> {
    pub(super) keyframe: bool,
    pub(super) opening: usize,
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
                access.sets.push(nal);
            }
        }
        access
    }

    pub(super) fn restating(&self, carried: &Sets, access: &Access) -> Vec<u8> {
        self.sets
            .0
            .iter()
            .filter(|(key, _)| !access.own.contains(key))
            .filter_map(|(key, declared)| carried.0.get(key).filter(|set| *set != declared))
            .flat_map(|set| self.prefixed(set))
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
    Some(Config {
        track,
        length: usize::from(avcc.get(4)? & 3) + 1,
        sets,
    })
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
