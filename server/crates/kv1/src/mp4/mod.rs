//! MP4 and QuickTime: the tables that say where every sample sits are read
//! once, the samples when somebody wants the film in them.

mod boxes;
mod fragments;
mod reads;
mod tables;
mod tracks;

use std::fs::File;
use std::io;
use std::ops::Range;
use std::os::unix::fs::FileExt;

use crate::bytes::{read, read_u32, read_u64, rescaled};
use crate::source::{Chosen, Opening, Span};
use crate::track::{Key, Kind, PICTURE, Sample, Track};

use boxes::{boxes, inside, whole};
pub(crate) use fragments::pictures;
#[cfg(test)]
pub(crate) use fragments::tests::in_fragments;
use reads::{Wanted, gather};
use tables::Tables;
#[cfg(test)]
pub(crate) use tracks::blank;
use tracks::{Held, held, scale};

const LARGEST: u64 = 256 << 20;
const MOST_BOXES: usize = 256;

pub(crate) struct Mp4 {
    file: File,
    tracks: Vec<Track>,
    tables: Vec<Tables>,
    keys: Vec<Key>,
    lasting: i64,
}

/// The box that tells the colors of a picture, out of those that say more of it.
pub(crate) fn colors(described: &[u8]) -> Option<&[u8]> {
    whole(described, b"colr")
}

impl Mp4 {
    /// `None` where `file` is not one, or is one already cut in fragments.
    pub(crate) fn open(file: &File) -> io::Result<Option<Self>> {
        match movie(file)? {
            Some(moov) => Ok(Self::of(file.try_clone()?, &moov)),
            None => Ok(None),
        }
    }

    fn of(file: File, moov: &[u8]) -> Option<Self> {
        let movie = scale(inside(moov, &[b"mvhd"])?)?;
        let is_whole = inside(moov, &[b"mvex"]).is_none();
        let held: Vec<Held> = boxes(moov, 0..moov.len())
            .filter(|found| is_whole && found.kind == *b"trak")
            .filter_map(|found| held(moov.get(found.inside)?, movie))
            .collect();
        let (mut tracks, tables): (Vec<_>, Vec<_>) = held
            .into_iter()
            .map(|held| (held.track, held.tables))
            .unzip();
        for (number, track) in tracks.iter_mut().enumerate() {
            track.number = number as u64;
        }
        let picture = tracks
            .iter()
            .position(|track| track.kind == Kind::Picture)?;
        Some(Self {
            keys: tables.get(picture)?.keys(),
            lasting: tables.get(picture)?.end(),
            file,
            tracks,
            tables,
        })
    }

    pub(crate) fn tracks(&self) -> &[Track] {
        &self.tracks
    }

    pub(crate) fn keys(&self) -> &[Key] {
        &self.keys
    }

    pub(crate) fn lasting(&self) -> i64 {
        self.lasting
    }

    pub(crate) fn read(
        &self,
        chosen: &Chosen<'_>,
        span: Span,
        buf: &mut Vec<u8>,
    ) -> io::Result<Vec<Sample>> {
        let index = |key: Key| key.place as usize;
        let pictures = span.from.map_or(0, index)..span.until.map_or(usize::MAX, index);
        let mut wanted = Vec::new();
        for (of, track) in chosen.tracks() {
            let time = |key: Key| rescaled(key.time, (chosen.picture.scale, track.scale));
            let times = span.from.map_or(i64::MIN, time)..span.until.map_or(i64::MAX, time);
            let indexes = match of {
                PICTURE => pictures.clone(),
                _ => self.heard(track, times),
            };
            wanted.extend(self.wanted((of, track), indexes));
        }
        gather(&self.file, &wanted, buf)
    }

    pub(crate) fn opening(
        &self,
        chosen: &Chosen<'_>,
        (least, buf): (usize, &mut Vec<u8>),
    ) -> io::Result<Opening> {
        const FIRST_PICTURES: usize = 48;
        let first = |of: usize| {
            if of == PICTURE {
                0..FIRST_PICTURES
            } else {
                0..least
            }
        };
        let wanted: Vec<Wanted> = chosen
            .tracks()
            .flat_map(|(of, track)| self.wanted((of, track), first(of)))
            .collect();
        Ok(Opening {
            samples: gather(&self.file, &wanted, buf)?,
            begins: self.begins(chosen.picture),
        })
    }

    fn begins(&self, picture: &Track) -> i64 {
        const REORDERED: usize = 16;
        let tracks = self.tracks.iter().zip(&self.tables);
        let shown = tracks.filter(|(track, _)| track.kind != Kind::Neither);
        let first = shown.filter_map(|(track, table)| {
            let first = table.times.iter().take(REORDERED).min()?;
            Some(rescaled(*first, (track.scale, picture.scale)))
        });
        first.min().unwrap_or(0)
    }

    /// The picture `key` is, or the first `most` bytes of a longer one.
    pub(crate) fn picture_at(
        &self,
        key: Key,
        (most, buf): (usize, &mut Vec<u8>),
    ) -> io::Result<Vec<u8>> {
        let picture = self.tracks.iter().find(|track| track.kind == Kind::Picture);
        let index = key.place as usize;
        let mut wanted = picture.map_or_else(Vec::new, |track| {
            self.wanted((PICTURE, track), index..index + 1)
        });
        for start in &mut wanted {
            start.sample.len = start.sample.len.min(most);
        }
        let found = gather(&self.file, &wanted, buf)?;
        let start = found.first().and_then(|sample| buf.get(sample.range()));
        Ok(start.unwrap_or_default().to_vec())
    }

    /// How much sooner than `key` the first picture that comes after it is shown.
    pub(crate) fn leading(&self, key: Key, picture: &Track) -> i64 {
        let table = self.tables.get(picture.number as usize);
        let after = table.and_then(|table| table.times.get(key.place as usize + 1..));
        let leading = after.unwrap_or_default().iter().take_while(|time| **time < key.time);
        leading.min().map_or(0, |first| key.time - first)
    }

    /// When the first sample of each track of sound from `key` on is heard.
    pub(crate) fn heard_from(&self, key: Key, chosen: &Chosen<'_>) -> Vec<Option<i64>> {
        let first = |sound: &&Track| {
            let time = rescaled(key.time, (chosen.picture.scale, sound.scale));
            let index = self.heard(sound, time..i64::MAX).start;
            let table = self.tables.get(sound.number as usize)?;
            table.times.get(index).copied()
        };
        chosen.sounds.iter().map(first).collect()
    }

    // The samples of a track of sound that begin within `times`.
    fn heard(&self, sound: &Track, times: Range<i64>) -> Range<usize> {
        let table = self.tables.get(sound.number as usize);
        let before =
            |end: i64| table.map_or(0, |table| table.times.partition_point(|time| *time < end));
        before(times.start)..before(times.end)
    }

    fn wanted(&self, (of, track): (usize, &Track), indexes: Range<usize>) -> Vec<Wanted> {
        let Some(table) = self.tables.get(track.number as usize) else {
            return Vec::new();
        };
        let indexes = indexes.start..indexes.end.min(table.sizes.len());
        let is_key = |index: &usize| table.is_key(*index as u32);
        indexes
            .map(|index| Wanted {
                place: table.places[index],
                sample: Sample {
                    of,
                    time: table.times[index],
                    is_key: is_key(&index),
                    at: 0,
                    len: table.sizes[index] as usize,
                },
            })
            .collect()
    }
}

fn movie(file: &File) -> io::Result<Option<Vec<u8>>> {
    let mut at = 0;
    for _ in 0..MOST_BOXES {
        let Some(found) = box_at(file, at)? else {
            return Ok(None);
        };
        if found.kind == *b"moov" && found.len <= LARGEST {
            return found.content(file, at).map(Some);
        }
        at = at.saturating_add(found.len);
    }
    Ok(None)
}

struct Found {
    kind: [u8; 4],
    len: u64,
    skipped: u64,
}

impl Found {
    fn content(&self, file: &File, at: u64) -> io::Result<Vec<u8>> {
        let ends = file.metadata()?.len();
        if at.saturating_add(self.len) > ends {
            return Err(io::Error::other("a box that ends after its file"));
        }
        let mut content = vec![0; (self.len - self.skipped) as usize];
        file.read_exact_at(&mut content, at + self.skipped)?;
        Ok(content)
    }
}

// `None` past the last box, and where a file does not begin with one.
fn box_at(file: &File, at: u64) -> io::Result<Option<Found>> {
    let mut head = [0; 16];
    let read_in = file.read_at(&mut head, at)?;
    let head = head.get(..read_in).unwrap_or_default();
    let (Some(short), Some(kind)) = (read_u32(head, 0), read::<4>(head, 4)) else {
        return Ok(None);
    };
    let (skipped, len) = match short {
        1 => (16, read_u64(head, 8).unwrap_or(0)),
        _ => (8, u64::from(short)),
    };
    let is_box = len >= skipped && (at > 0 || kind.iter().all(u8::is_ascii_graphic));
    Ok(is_box.then_some(Found { kind, len, skipped }))
}

#[cfg(test)]
mod tests;
