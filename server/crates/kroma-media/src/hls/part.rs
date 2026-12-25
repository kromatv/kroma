//! One part of a segment, for a player to show the beginning of a film before
//! the rest of its first scene is there. ffmpeg cuts at keyframes only, up to
//! ten seconds apart; a part ends anywhere, and each but the first goes on from
//! the one before.

use super::boxes::{first, read_time, top};
use super::fragment::{Track, only, tracks};
use super::naming::{seg_index, seg_name};
use super::samples::{Sample, samples_of};

const PART_SECONDS: f64 = 0.5;
const MOST_PARTS: u32 = 64;
const EVERY_FIELD: u32 = 0x00_0f01;
const TFDT: usize = 20;
const TRUN: usize = 20;
const ENTRY: usize = 16;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Part {
    pub(super) segment: u64,
    at: u32,
    of: u32,
}

impl Part {
    /// The parts of segment `segment`, which lasts `seconds`.
    pub(super) fn all(segment: u64, seconds: f64) -> impl Iterator<Item = Self> {
        let of = ((seconds / PART_SECONDS).ceil() as u32).clamp(1, MOST_PARTS);
        (0..of).map(move |at| Self { segment, at, of })
    }

    pub(super) fn of_name(name: &str) -> Option<Self> {
        let (segment, share) = name.strip_suffix(".m4s")?.split_once('.')?;
        let (at, of) = share.split_once("of")?;
        let part = Self {
            segment: seg_index(&format!("{segment}.m4s"))?,
            at: at.parse().ok()?,
            of: of.parse().ok()?,
        };
        (part.at < part.of && part.of <= MOST_PARTS).then_some(part)
    }

    pub(super) fn name(self) -> String {
        let segment = seg_name(self.segment);
        let segment = segment.trim_suffix(".m4s");
        format!("{segment}.{}of{}.m4s", self.at, self.of)
    }

    pub(super) fn seconds(self, whole: f64) -> f64 {
        whole / f64::from(self.of)
    }

    /// This part of `segment`. One that cannot be taken apart is its own first
    /// part, and has nothing in the others.
    pub(super) fn out_of(self, segment: &[u8]) -> Vec<u8> {
        match self.cut(segment) {
            Some(part) => part,
            None if self.at == 0 => segment.to_vec(),
            None => Vec::new(),
        }
    }

    fn cut(self, segment: &[u8]) -> Option<Vec<u8>> {
        let moof = only(segment, 0..segment.len(), b"moof")?;
        let mfhd = first(segment, &moof, b"mfhd")?;
        let shares = tracks(segment, &moof)?
            .iter()
            .map(|track| self.share(segment, track))
            .collect::<Option<Vec<_>>>()?;
        let shares: Vec<Share<'_>> = shares
            .into_iter()
            .filter(|share| !share.samples.is_empty())
            .collect();
        let brand = top(segment, b"styp")
            .and_then(|styp| segment.get(styp.start..styp.inner().end))
            .unwrap_or_default();
        let header = segment.get(mfhd.start..mfhd.inner().end)?;
        Some([brand, &fragment(header, &shares)].concat())
    }

    fn share<'a>(self, segment: &'a [u8], track: &Track) -> Option<Share<'a>> {
        let samples = samples_of(segment, track)?;
        let whole: u64 = samples.iter().map(|sample| u64::from(sample.duration)).sum();
        let mut share = Share::opening(segment, track)?;
        let mut data = track.data;
        let mut ticks = 0;
        for sample in samples {
            let end = data.checked_add(usize::try_from(sample.size).ok()?)?;
            if self.holds(ticks, whole) {
                if share.samples.is_empty() {
                    share.decoded += ticks;
                }
                share.data.push(segment.get(data..end)?);
                share.samples.push(sample);
            }
            data = end;
            ticks += u64::from(sample.duration);
        }
        Some(share)
    }

    fn holds(self, ticks: u64, whole: u64) -> bool {
        let (at, of) = (u128::from(self.at), u128::from(self.of));
        let place = (u128::from(ticks) * of).checked_div(u128::from(whole));
        place.unwrap_or(0) == at
    }
}

struct Share<'a> {
    header: &'a [u8],
    version: u8,
    decoded: u64,
    samples: Vec<Sample>,
    data: Vec<&'a [u8]>,
}

impl<'a> Share<'a> {
    fn opening(segment: &'a [u8], track: &Track) -> Option<Self> {
        let tfhd = first(segment, &track.traf, b"tfhd")?;
        let tfdt = first(segment, &track.traf, b"tfdt")?;
        Some(Self {
            header: segment.get(tfhd.start..tfhd.inner().end)?,
            version: track.trun.version(segment),
            decoded: read_time(segment, tfdt.body + 4, tfdt.version(segment))?,
            samples: Vec::new(),
            data: Vec::new(),
        })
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
            &[self.header, &boxed(*b"tfdt", &tfdt), &boxed(*b"trun", &trun)],
        )
    }
}

fn fragment(header: &[u8], shares: &[Share<'_>]) -> Vec<u8> {
    let mut data = 8 + header.len() + shares.iter().map(Share::len).sum::<usize>() + 8;
    let mut inside = vec![header.to_vec()];
    for share in shares {
        inside.push(share.traf(data));
        data += share.bytes();
    }
    let media: Vec<&[u8]> = shares
        .iter()
        .flat_map(|share| share.data.iter().copied())
        .collect();
    let moof = boxed(*b"moof", &[&inside.concat()]);
    [moof, boxed(*b"mdat", &media)].concat()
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
