use crate::bytes::{believed, read_u32};
use crate::track::Key;

use super::boxes::inside;

/// Every sample of a track: how long it is, where it sits, when it is shown.
#[derive(Default)]
pub(super) struct Tables {
    pub(super) sizes: Vec<u32>,
    pub(super) places: Vec<u64>,
    pub(super) times: Vec<i64>,
    keys: Option<Vec<u32>>,
}

impl Tables {
    /// Reads the `stbl` box of a track whose clock begins `opening` ticks in.
    pub(super) fn read(stbl: &[u8], opening: i64) -> Option<Self> {
        let sizes = sizes(inside(stbl, &[b"stsz"])?)?;
        let places = places(stbl, &sizes)?;
        let mut times = decoded(inside(stbl, &[b"stts"])?, sizes.len());
        times.resize(sizes.len(), times.last().copied().unwrap_or(0));
        if let Some(shifts) = inside(stbl, &[b"ctts"]) {
            shown_later(&mut times, shifts);
        }
        times
            .iter_mut()
            .for_each(|time| *time = believed(*time + opening));
        Some(Self {
            keys: inside(stbl, &[b"stss"]).map(keys),
            sizes,
            places,
            times,
        })
    }

    /// The samples nothing before them is needed for. A track that names none
    /// needs nothing for any.
    pub(super) fn keys(&self) -> Vec<Key> {
        let key = |index: u32| {
            Some(Key {
                time: *self.times.get(index as usize)?,
                place: u64::from(index),
            })
        };
        match &self.keys {
            Some(keys) => keys.iter().filter_map(|index| key(*index)).collect(),
            None => (0..self.times.len() as u32).filter_map(key).collect(),
        }
    }

    pub(super) fn is_key(&self, index: u32) -> bool {
        let keys = self.keys.as_ref();
        keys.is_none_or(|keys| keys.binary_search(&index).is_ok())
    }

    /// How long the last sample lasts, by the ones before it.
    pub(super) fn step(&self) -> i64 {
        let count = self.times.len() as i64;
        let ends = self.times.iter().min().zip(self.times.iter().max());
        ends.map_or(0, |(first, last)| (last - first) / (count - 1).max(1))
    }

    pub(super) fn end(&self) -> i64 {
        self.times.iter().max().copied().unwrap_or(0) + self.step()
    }
}

// Pairs of numbers after a count, as most tables hold them.
fn rows<const N: usize>(table: &[u8]) -> impl Iterator<Item = [u32; N]> + '_ {
    let count = read_u32(table, 4).unwrap_or(0) as usize;
    let rows = table.get(8..).unwrap_or_default().chunks_exact(4 * N);
    rows.take(count)
        .map(|row| std::array::from_fn(|column| read_u32(row, 4 * column).unwrap_or(0)))
}

fn sizes(table: &[u8]) -> Option<Vec<u32>> {
    let each = read_u32(table, 4)?;
    let count = read_u32(table, 8)? as usize;
    if each > 0 {
        return (count <= 1 << 26).then(|| vec![each; count]);
    }
    let (sizes, _) = table.get(12..)?.as_chunks();
    Some(
        sizes
            .iter()
            .take(count)
            .map(|size| u32::from_be_bytes(*size))
            .collect(),
    )
}

fn chunks(stbl: &[u8]) -> Option<Vec<u64>> {
    if let Some(near) = inside(stbl, &[b"stco"]) {
        return Some(rows::<1>(near).map(|[at]| u64::from(at)).collect());
    }
    let far = inside(stbl, &[b"co64"])?;
    let count = read_u32(far, 4)? as usize;
    let (places, _) = far.get(8..)?.as_chunks();
    Some(
        places
            .iter()
            .take(count)
            .map(|at| u64::from_be_bytes(*at))
            .collect(),
    )
}

fn places(stbl: &[u8], sizes: &[u32]) -> Option<Vec<u64>> {
    let runs: Vec<[u32; 3]> = rows(inside(stbl, &[b"stsc"])?).collect();
    let mut left = sizes.iter();
    let mut places = Vec::with_capacity(sizes.len());
    let mut run = 0;
    for (index, chunk) in chunks(stbl)?.into_iter().enumerate() {
        while runs
            .get(run + 1)
            .is_some_and(|next| next[0] as usize <= index + 1)
        {
            run += 1;
        }
        let [_, held, _] = *runs.get(run)?;
        let mut at = chunk;
        for size in left.by_ref().take(held as usize) {
            places.push(at);
            at = at.saturating_add(u64::from(*size));
        }
    }
    (places.len() == sizes.len()).then_some(places)
}

fn decoded(table: &[u8], count: usize) -> Vec<i64> {
    let mut times = Vec::with_capacity(count);
    let mut now = 0;
    for [held, lasting] in rows(table) {
        for _ in 0..(held as usize).min(count - times.len()) {
            times.push(now);
            now += i64::from(lasting);
        }
    }
    times
}

fn shown_later(times: &mut [i64], table: &[u8]) {
    let mut left = times.iter_mut();
    for [held, later] in rows(table) {
        for time in left.by_ref().take(held as usize) {
            *time += i64::from(later.cast_signed());
        }
    }
}

fn keys(table: &[u8]) -> Vec<u32> {
    rows(table)
        .map(|[number]| number.saturating_sub(1))
        .collect()
}
