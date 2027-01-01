//! Matroska: its head and its index are read once, a run of clusters when
//! somebody wants the film in it.

mod blocks;
mod ebml;
mod head;
mod lace;
mod reads;
mod survey;
mod tags;
#[cfg(test)]
pub(crate) mod testing;
mod tracks;
mod walk;
mod written;

use std::fs::File;
use std::io;
use std::ops::Range;

use crate::bytes::{LARGEST_READ, believed, read_into};
use crate::index::Index;
use crate::source::{Chosen, Opening, Span};
use crate::track::{Key, Kind, Sample, Track};

use blocks::{Block, Blocks};
use head::Head;
use reads::Reads;
pub(crate) use written::Written;

const PAST_THE_END: usize = 16 << 10;
const FURTHER: usize = 1 << 20;
const LONGEST_OPENING: usize = 16 << 20;

pub(crate) struct Matroska {
    file: File,
    len: u64,
    head: Head,
}

impl Matroska {
    /// `None` where `file` is not one.
    pub(crate) fn open(file: &File) -> io::Result<Option<Self>> {
        let Some(segment) = head::segment(file)? else {
            return Ok(None);
        };
        Ok(Some(Self {
            head: head::read(file, segment)?,
            len: file.metadata()?.len(),
            file: file.try_clone()?,
        }))
    }

    pub(crate) fn tracks(&self) -> &[Track] {
        &self.head.tracks
    }

    pub(crate) fn keys(&self) -> &[Key] {
        &self.head.keys
    }

    pub(crate) fn lasting(&self) -> i64 {
        self.head.lasting
    }

    /// Has the film go by `index` in place of what its file says, unless the file was
    /// cut long before the end it tells of.
    pub(crate) fn go_by(&mut self, index: &Index) {
        const ASIDE: u64 = 5_000_000_000;
        let scale = self
            .head
            .tracks
            .iter()
            .find(|track| track.kind == Kind::Picture);
        let aside = scale.map_or(0, |picture| ticks(ASIDE, picture.scale));
        if index.lasting() + aside < self.head.lasting {
            return;
        }
        self.head.keys = index.keys().to_vec();
        self.head.lasting = self.head.lasting.max(index.lasting());
    }

    /// The index of `picture` as going through the film tells it, or `None` once
    /// `goes_on` says no.
    pub(crate) fn survey(
        &self,
        picture: &Track,
        goes_on: &mut dyn FnMut() -> bool,
    ) -> io::Result<Option<Index>> {
        let first = self.head.first_cluster;
        survey::survey(&self.reads()?, (first, picture), goes_on)
    }

    /// How much sooner than `key` the first picture that comes after it is shown.
    pub(crate) fn leading(&self, key: Key, picture: &Track) -> io::Result<i64> {
        survey::leading(&self.reads()?, (key, picture))
    }

    /// When the first sample of each track of sound the file has after `key` is heard.
    pub(crate) fn heard_from(&self, key: Key, chosen: &Chosen<'_>) -> io::Result<Vec<Option<i64>>> {
        survey::heard_from(&self.reads()?, (key, chosen))
    }

    fn reads(&self) -> io::Result<Reads> {
        Ok(Reads {
            file: self.file.try_clone()?,
            len: self.len,
        })
    }

    pub(crate) fn opening(
        &self,
        chosen: &Chosen<'_>,
        (least, buf): (usize, &mut Vec<u8>),
    ) -> io::Result<Opening> {
        let mut want = FURTHER;
        loop {
            let have = self.read_some(self.head.first_cluster, want, buf)?;
            let read = buf.get(..have).unwrap_or_default();
            let found = samples(read, chosen, (None, None));
            let held = |of: usize| found.iter().filter(|sample| sample.of == of).count();
            let is_enough = chosen.tracks().all(|(of, _)| held(of) >= least);
            if is_enough || have < want || want >= LONGEST_OPENING {
                return Ok(Opening {
                    begins: self.begins(read),
                    samples: found,
                });
            }
            want *= 2;
        }
    }

    // When the earliest of its tracks is shown or heard, and never before the clock.
    fn first_heard(&self) -> io::Result<i64> {
        let mut buf = Vec::new();
        let have = self.read_some(self.head.first_cluster, FURTHER, &mut buf)?;
        Ok(self.begins(buf.get(..have).unwrap_or_default()).max(0))
    }

    fn begins(&self, read: &[u8]) -> i64 {
        let heard = |block: Block| {
            let track = self
                .head
                .tracks
                .iter()
                .find(|track| track.number == block.track)?;
            (track.kind != Kind::Neither).then_some(block.time - track.late)
        };
        Blocks::new(read).filter_map(heard).min().unwrap_or(0)
    }

    /// The picture `key` is, or no more than about `most` bytes of a longer one.
    pub(crate) fn picture_at(
        &self,
        chosen: &Chosen<'_>,
        key: Key,
        (most, buf): (usize, &mut Vec<u8>),
    ) -> io::Result<Vec<u8>> {
        const HEADS: usize = 64 << 10;
        let mut want = HEADS;
        loop {
            let have = self.read_some(key.place, want, buf)?;
            let read = buf.get(..have).unwrap_or_default();
            let there = Blocks::new(read).find(|block| {
                block.track == chosen.picture.number && block.is_key && block.time >= key.time
            });
            let enough = there.map(|block| block.end.min(block.at.saturating_add(most)));
            let is_all = have < want || want >= LONGEST_OPENING;
            if is_all || enough.is_some_and(|enough| enough <= have) {
                let found = there.and_then(|block| read.get(block.at..block.end.min(have)));
                let start = found.map_or(&[][..], |_| &chosen.picture.prefix);
                return Ok([start, found.unwrap_or_default()].concat());
            }
            want = enough.unwrap_or(want * 4).min(LONGEST_OPENING);
        }
    }

    fn read_some(&self, from: u64, want: usize, buf: &mut Vec<u8>) -> io::Result<usize> {
        let left = usize::try_from(self.len.saturating_sub(from)).unwrap_or(usize::MAX);
        let len = want.min(left);
        read_into(buf, &self.file, (from, 0..len))?;
        Ok(len)
    }

    /// Reads what lies between two pictures, which may each sit in the middle of
    /// a cluster, and puts it after what `buf` holds.
    pub(crate) fn read(
        &self,
        chosen: &Chosen<'_>,
        span: Span,
        buf: &mut Vec<u8>,
    ) -> io::Result<Vec<Sample>> {
        let from = span.from.map_or(self.head.first_cluster, |from| from.place);
        let left = usize::try_from(self.len.saturating_sub(from)).unwrap_or(usize::MAX);
        let first = span.until.map_or(left, |until| {
            let apart = usize::try_from(until.place.saturating_sub(from));
            apart.unwrap_or(left).saturating_add(PAST_THE_END)
        });
        let before = buf.len();
        let mut have = 0;
        let mut want = first.min(left);
        loop {
            self.go_on(buf, (from, have..want))?;
            have = want;
            let read = buf.get(before..).unwrap_or_default();
            if let Some(samples) = whole(read, chosen, span) {
                return Ok(after(before, samples));
            }
            if have == left {
                return Ok(after(before, samples(read, chosen, (span.from, None))));
            }
            want = (have + FURTHER).min(left);
        }
    }

    // Reads the bytes `more` past `from` to the end of `buf`.
    fn go_on(&self, buf: &mut Vec<u8>, (from, more): (u64, Range<usize>)) -> io::Result<()> {
        if more.end as u64 > LARGEST_READ {
            return Err(io::Error::other("a piece too large to be one"));
        }
        let place = buf.len()..buf.len() + more.len();
        read_into(buf, &self.file, (from + more.start as u64, place))
    }
}

fn after(before: usize, mut samples: Vec<Sample>) -> Vec<Sample> {
    samples.iter_mut().for_each(|sample| sample.at += before);
    samples
}

// How many ticks of which a second has `scale` so many nanoseconds are.
fn ticks(nanoseconds: u64, scale: u32) -> i64 {
    believed(i128::from(nanoseconds) * i128::from(scale) / 1_000_000_000)
}

// `None` while the picture that ends the span is not among what was read.
fn whole(read: &[u8], chosen: &Chosen<'_>, span: Span) -> Option<Vec<Sample>> {
    let until = span.until?;
    let picture = chosen.picture.number;
    let end = Blocks::new(read)
        .find(|block| block.track == picture && block.is_key && block.time >= until.time)?;
    Some(samples(read, chosen, (span.from, Some(end.at))))
}

fn samples(
    read: &[u8],
    chosen: &Chosen<'_>,
    (from, end): (Option<Key>, Option<usize>),
) -> Vec<Sample> {
    let end = end.unwrap_or(usize::MAX);
    let picture = chosen.picture.number;
    let is_at = |block: &Block, from: Key| {
        block.track == picture && block.is_key && block.time >= from.time
    };
    let mut samples = Vec::with_capacity(512);
    Blocks::new(read)
        .take_while(|block| block.at < end)
        .skip_while(|block| from.is_some_and(|from| !is_at(block, from)))
        .filter(|block| block.end <= read.len())
        .for_each(|block| laced(read, chosen, (&block, &mut samples)));
    samples
}

fn laced(read: &[u8], chosen: &Chosen<'_>, (block, samples): (&Block, &mut Vec<Sample>)) {
    let Some((of, track)) = chosen
        .tracks()
        .find(|(_, track)| track.number == block.track)
    else {
        return;
    };
    let frames = lace::frames(read, block.at..block.end, block.lacing).unwrap_or_default();
    let later = |index: usize| ticks(track.lasting.saturating_mul(index as u64), track.scale);
    samples.extend(frames.iter().enumerate().map(|(index, frame)| Sample {
        of,
        time: block.time - track.late + later(index),
        is_key: block.is_key,
        at: frame.start,
        len: frame.len(),
    }));
}

#[cfg(test)]
mod tests;
