//! The subtitles of a Matroska film. Its index names the place of each, so they
//! are read there and the film around them is not.

mod entry;
mod places;
mod runs;
mod shape;
mod walk;

use std::fs::File;
use std::io;
use std::ops::{ControlFlow, Range};

use super::blocks::{BLOCK_GROUP, Block, Blocks, SIMPLE_BLOCK};
use super::ebml::element;
use super::{Matroska, head};
use crate::captions::Caption;
use crate::track::Key;
use entry::Entry;
use places::Place;
use runs::Reads;
use shape::Shape;
use walk::Walk;

const NANOSECONDS: i64 = 1_000_000;
// Subtitles sit a little before or after the picture they are shown on.
const ASIDE: i64 = 10_000;

pub(crate) struct Written {
    reads: Reads,
    first_cluster: u64,
    keys: Vec<Key>,
    clock: Clock,
    entries: Vec<Entry>,
    shape: Shape,
}

/// How a tick of the file comes to milliseconds since the film began.
#[derive(Clone, Copy)]
struct Clock {
    tick: i64,
    begins: i64,
}

impl Clock {
    fn told(self, time: i64) -> i64 {
        (time - self.begins).saturating_mul(self.tick) / NANOSECONDS
    }

    fn lasting(self, ticks: u64) -> i64 {
        i64::try_from(ticks).unwrap_or(0).saturating_mul(self.tick) / NANOSECONDS
    }
}

impl Written {
    /// `None` where `file` is not a Matroska one.
    pub(crate) fn open(file: &File) -> io::Result<Option<Self>> {
        let Some(film) = Matroska::open(file)? else {
            return Ok(None);
        };
        let Some(segment) = head::segment(file)? else {
            return Ok(None);
        };
        let found = head::found(file, segment)?;
        let begins = film.first_heard()?;
        let mut entries = entry::entries(&found.tracks);
        places::of_each(&mut entries, &found.index, segment);
        Ok(Some(Self {
            reads: Reads {
                file: file.try_clone()?,
                len: film.len,
            },
            first_cluster: found.first_cluster,
            clock: Clock {
                tick: head::tick(&found.info),
                begins,
            },
            keys: film.head.keys,
            entries,
            shape: Shape::of(&found.tracks),
        }))
    }

    pub(crate) fn codecs(&self) -> impl Iterator<Item = &str> {
        self.entries.iter().map(|entry| entry.codec.as_str())
    }

    pub(crate) fn config(&self, nth: usize) -> &[u8] {
        self.entries.get(nth).map_or(&[], |entry| &entry.config)
    }

    /// Width over height of a frame of `size` pixels laid over the film.
    pub(crate) fn ratio(&self, size: (u16, u16)) -> f64 {
        self.shape.ratio(size)
    }

    /// Whether the index names the places of the track, and what it holds can be
    /// undone. A program that lists the subtitles of one track does it for all, so
    /// one without a place beside others has nothing in it.
    pub(crate) fn is_listed(&self, nth: usize) -> bool {
        let lists_any = self.entries.iter().any(|entry| !entry.places.is_empty());
        lists_any
            && self
                .entries
                .get(nth)
                .is_some_and(|entry| entry.packed.is_some())
    }

    /// When each subtitle of the track is shown, by the index.
    pub(crate) fn times(&self, nth: usize) -> Vec<i64> {
        let places = self.entries.get(nth).map_or(&[][..], |entry| &entry.places);
        places
            .iter()
            .map(|place| self.clock.told(place.time))
            .collect()
    }

    /// Those of `tracks` shown within `span`, in the order of the file.
    pub(crate) fn read(
        &self,
        tracks: &[usize],
        span: &Range<i64>,
        each: &mut dyn FnMut(Caption) -> ControlFlow<()>,
    ) -> io::Result<()> {
        if !tracks.iter().all(|nth| self.is_listed(*nth)) {
            return self.go_through(tracks, span, each);
        }
        runs::read(
            &self.reads,
            &self.within(tracks, span),
            &mut |nth, place, group| {
                let entry = &self.entries[nth];
                let made = match group {
                    Some(group) => entry.caption(group, place.time),
                    None => self.searched(entry, place)?,
                };
                let Some(mut made) = made else {
                    return Ok(ControlFlow::Continue(()));
                };
                made.lasting = made.lasting.or(place.lasting);
                Ok(each(self.shown(nth, made)))
            },
        )
    }

    // Where each of them is, in the order of the file.
    fn within(&self, tracks: &[usize], span: &Range<i64>) -> Vec<(usize, Place)> {
        let is_shown = |place: &&Place| span.contains(&self.clock.told(place.time));
        let of = |nth: &usize| {
            let places = self
                .entries
                .get(*nth)
                .map_or(&[][..], |entry| &entry.places);
            let shown = places.iter().filter(is_shown).copied();
            shown.map(|place| (*nth, place)).collect::<Vec<_>>()
        };
        let mut places: Vec<(usize, Place)> = tracks.iter().flat_map(of).collect();
        places.sort_unstable_by_key(|(_, place)| (place.cluster, place.inside, place.time));
        places
    }

    fn shown(&self, track: usize, made: entry::Made) -> Caption {
        let from = self.clock.told(made.time);
        Caption {
            track,
            from,
            until: made
                .lasting
                .map(|ticks| from.saturating_add(self.clock.lasting(ticks))),
            bytes: made.bytes,
        }
    }

    // The subtitle of a file whose index names clusters alone.
    fn searched(&self, entry: &Entry, place: &Place) -> io::Result<Option<entry::Made>> {
        let mut walk = Walk::new(&self.reads, place.cluster);
        while let Some(step) = walk.next()? {
            if step.time > place.time + ASIDE {
                break;
            }
            if step.track == entry.number && step.time == place.time {
                return Ok(entry.caption(&self.reads.exactly(step.at, step.len)?, step.time));
            }
        }
        Ok(None)
    }

    fn go_through(
        &self,
        tracks: &[usize],
        span: &Range<i64>,
        each: &mut dyn FnMut(Caption) -> ControlFlow<()>,
    ) -> io::Result<()> {
        let mut walk = Walk::new(&self.reads, self.cluster_before(span.start));
        while let Some(step) = walk.next()? {
            let time = self.clock.told(step.time);
            if time - ASIDE > span.end {
                break;
            }
            let asked = tracks.iter().find(|nth| self.is_of(**nth, step.track));
            let Some(nth) = asked.filter(|_| span.contains(&time)) else {
                continue;
            };
            let group = self.reads.exactly(step.at, step.len)?;
            let made = self.entries[*nth].caption(&group, step.time);
            if made.is_some_and(|made| each(self.shown(*nth, made)).is_break()) {
                break;
            }
        }
        Ok(())
    }

    // The cluster from which nothing shown at `time` or later is left out.
    fn cluster_before(&self, time: i64) -> u64 {
        let is_before = |key: &Key| self.clock.told(key.time) + ASIDE <= time;
        let after = self.keys.partition_point(is_before);
        let before = after.checked_sub(1).and_then(|last| self.keys.get(last));
        before.map_or(self.first_cluster, |key| key.place)
    }

    fn is_of(&self, nth: usize, track: u64) -> bool {
        self.entries
            .get(nth)
            .is_some_and(|entry| entry.number == track)
    }
}

// The block that begins `bytes`, by itself or in a group, where it is one of `track`.
fn block_of(bytes: &[u8], track: u64) -> Option<Block> {
    let found = element(bytes, 0)?;
    let block = [BLOCK_GROUP, SIMPLE_BLOCK]
        .contains(&found.id)
        .then(|| Blocks::new(bytes).next());
    block
        .flatten()
        .filter(|block| block.track == track && block.lacing == 0)
}

#[cfg(test)]
mod tests;
