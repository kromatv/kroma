//! Some samples of a segment as a segment of their own. ffmpeg cuts at keyframes
//! only; an excerpt begins anywhere, and goes on from whatever came before it.
//! Where one is left out, the one before it lasts until the next.

use super::boxes::{first, read_time, top};
use super::fragment::{Track, only, tracks};
use super::samples::{Sample, samples_of};

const EVERY_FIELD: u32 = 0x00_0f01;
const TFDT: usize = 20;
const TRUN: usize = 20;
const ENTRY: usize = 16;

/// When a sample of a segment is decoded.
pub(super) struct Moment {
    pub(super) track: u32,
    /// How many of its track come before it in the segment.
    pub(super) index: usize,
    /// On the clock of its track.
    pub(super) at: u64,
    /// Since the first of its track in the segment.
    pub(super) since: u64,
    /// How long its track lasts in the segment.
    pub(super) of: u64,
}

/// The samples of `segment` that `kept` says yes to, empty where there are none.
/// `None` where the segment cannot be taken apart.
pub(super) fn excerpt(segment: &[u8], kept: impl Fn(&Moment) -> bool) -> Option<Vec<u8>> {
    let moof = only(segment, 0..segment.len(), b"moof")?;
    let mfhd = first(segment, &moof, b"mfhd")?;
    let shares = tracks(segment, &moof)?
        .iter()
        .map(|track| Share::of(segment, track, &kept))
        .collect::<Option<Vec<_>>>()?;
    let shares: Vec<Share<'_>> = shares
        .into_iter()
        .filter(|share| !share.samples.is_empty())
        .collect();
    if shares.is_empty() {
        return Some(Vec::new());
    }
    let brand = top(segment, b"styp")
        .and_then(|styp| segment.get(styp.start..styp.inner().end))
        .unwrap_or_default();
    let header = segment.get(mfhd.start..mfhd.inner().end)?;
    Some(fragment((brand, header), &shares))
}

/// When the last sample of each track of `segment` is decoded.
pub(super) fn last_decoded(segment: &[u8]) -> Vec<(u32, u64)> {
    let last = |track: &Track| {
        let samples = samples_of(segment, track)?;
        let (_, before) = samples.split_last()?;
        Some((
            track.id(segment)?,
            begins(segment, track)? + lasting(before),
        ))
    };
    only(segment, 0..segment.len(), b"moof")
        .and_then(|moof| tracks(segment, &moof))
        .map(|tracks| tracks.iter().filter_map(last).collect())
        .unwrap_or_default()
}

fn begins(segment: &[u8], track: &Track) -> Option<u64> {
    let tfdt = first(segment, &track.traf, b"tfdt")?;
    read_time(segment, tfdt.body + 4, tfdt.version(segment))
}

fn lasting(samples: &[Sample]) -> u64 {
    samples
        .iter()
        .map(|sample| u64::from(sample.duration))
        .sum()
}

struct Share<'a> {
    header: &'a [u8],
    version: u8,
    decoded: u64,
    until: u64,
    samples: Vec<Sample>,
    data: Vec<&'a [u8]>,
}

impl<'a> Share<'a> {
    fn of(segment: &'a [u8], track: &Track, kept: impl Fn(&Moment) -> bool) -> Option<Self> {
        let samples = samples_of(segment, track)?;
        let mut share = Self::opening(segment, track)?;
        let mut moment = Moment {
            track: track.id(segment)?,
            index: 0,
            at: share.decoded,
            since: 0,
            of: lasting(&samples),
        };
        let mut data = track.data;
        for sample in samples {
            let end = data.checked_add(usize::try_from(sample.size).ok()?)?;
            if kept(&moment) {
                share.take(&moment, sample, segment.get(data..end)?);
            }
            data = end;
            moment.index += 1;
            moment.at += u64::from(sample.duration);
            moment.since += u64::from(sample.duration);
        }
        Some(share)
    }

    fn opening(segment: &'a [u8], track: &Track) -> Option<Self> {
        let tfhd = first(segment, &track.traf, b"tfhd")?;
        let decoded = begins(segment, track)?;
        Some(Self {
            header: segment.get(tfhd.start..tfhd.inner().end)?,
            version: track.trun.version(segment),
            decoded,
            until: decoded,
            samples: Vec::new(),
            data: Vec::new(),
        })
    }

    fn take(&mut self, moment: &Moment, sample: Sample, data: &'a [u8]) {
        match self.samples.last_mut() {
            Some(before) => before.lasts_longer(moment.at - self.until),
            None => self.decoded = moment.at,
        }
        self.until = moment.at + u64::from(sample.duration);
        self.samples.push(sample);
        self.data.push(data);
    }

    fn len(&self) -> usize {
        8 + self.header.len() + TFDT + TRUN + self.samples.len() * ENTRY
    }

    fn bytes(&self) -> usize {
        self.data.iter().map(|sample| sample.len()).sum()
    }

    fn traf(&self, data: usize) -> Vec<u8> {
        let entries: Vec<u8> = self
            .samples
            .iter()
            .flat_map(Sample::fields)
            .flat_map(u32::to_be_bytes)
            .collect();
        let trun = [
            &(u32::from(self.version) << 24 | EVERY_FIELD).to_be_bytes()[..],
            &size(self.samples.len()),
            &size(data),
            &entries,
        ];
        let tfdt = [&[1, 0, 0, 0][..], &self.decoded.to_be_bytes()];
        boxed(
            *b"traf",
            &[
                self.header,
                &boxed(*b"tfdt", &tfdt),
                &boxed(*b"trun", &trun),
            ],
        )
    }
}

fn fragment((brand, header): (&[u8], &[u8]), shares: &[Share<'_>]) -> Vec<u8> {
    let begins = 8 + header.len() + shares.iter().map(Share::len).sum::<usize>() + 8;
    let mut data = begins;
    let mut inside = vec![header.to_vec()];
    for share in shares {
        inside.push(share.traf(data));
        data += share.bytes();
    }
    let mut out = Vec::with_capacity(brand.len() + data);
    out.extend_from_slice(brand);
    out.extend(boxed(*b"moof", &[&inside.concat()]));
    out.extend(size(8 + data - begins));
    out.extend(b"mdat");
    for sample in shares.iter().flat_map(|share| &share.data) {
        out.extend_from_slice(sample);
    }
    out
}

fn boxed(kind: [u8; 4], content: &[&[u8]]) -> Vec<u8> {
    let length = content.iter().map(|part| part.len()).sum::<usize>();
    let mut out = Vec::with_capacity(8 + length);
    out.extend(size(8 + length));
    out.extend(kind);
    out.extend(content.iter().copied().flatten());
    out
}

fn size(length: usize) -> [u8; 4] {
    u32::try_from(length).unwrap_or(u32::MAX).to_be_bytes()
}

#[cfg(test)]
mod tests;
