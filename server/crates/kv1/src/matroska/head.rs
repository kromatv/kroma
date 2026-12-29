use std::fs::File;
use std::io;
use std::os::unix::fs::FileExt;

use super::ebml::{Element, child, children, element, float};
use super::tags::Tags;
use super::tracks::tracks;
use crate::bytes::{believed, number};
use crate::track::{Key, Kind, Track};

const FILE: u64 = 0x1A45_DFA3;
const SEGMENT: u64 = 0x1853_8067;
const PLACES: u64 = 0x114D_9B74;
const INFO: u64 = 0x1549_A966;
const TRACKS: u64 = 0x1654_AE6B;
const CLUSTER: u64 = 0x1F43_B675;
const INDEX: u64 = 0x1C53_BB6B;
const TAGS: u64 = 0x1254_C367;

const ELEMENT_HEAD: usize = 16;
const LARGEST: usize = 64 << 20;
const MOST_ELEMENTS: usize = 256;
const NANOSECONDS: i64 = 1_000_000_000;

/// What a file says of itself before its first cluster, and its index of
/// pictures wherever that sits.
pub(super) struct Head {
    pub(super) tracks: Vec<Track>,
    pub(super) keys: Vec<Key>,
    /// How long the film lasts, in ticks of its clock.
    pub(super) lasting: i64,
    pub(super) first_cluster: u64,
}

struct Reader<'a> {
    file: &'a File,
    segment: u64,
}

#[derive(Default)]
pub(super) struct Found {
    pub(super) info: Vec<u8>,
    pub(super) tracks: Vec<u8>,
    pub(super) index: Vec<u8>,
    places: Vec<(u64, u64)>,
    pub(super) first_cluster: u64,
}

impl Reader<'_> {
    fn element(&self, at: u64) -> io::Result<Option<Element>> {
        let mut head = [0; ELEMENT_HEAD];
        let read = self.file.read_at(&mut head, at)?;
        Ok(element(head.get(..read).unwrap_or_default(), 0))
    }

    fn content(&self, at: u64, found: Element) -> io::Result<Vec<u8>> {
        let len = found.len.filter(|len| *len <= LARGEST);
        let len = len.ok_or_else(|| io::Error::other("an element too large to be one"))?;
        let mut content = vec![0; len];
        self.file
            .read_exact_at(&mut content, at + found.body as u64)?;
        Ok(content)
    }

    // The content of the element of kind `id` at a place the file names.
    fn named(&self, found: &Found, id: u64) -> io::Result<Vec<u8>> {
        let Some((_, place)) = found.places.iter().find(|(named, _)| *named == id) else {
            return Ok(Vec::new());
        };
        let at = self.segment.saturating_add(*place);
        match self.element(at)?.filter(|there| there.id == id) {
            Some(there) => self.content(at, there),
            None => Ok(Vec::new()),
        }
    }

    fn before_the_film(&self) -> io::Result<Found> {
        let mut found = Found::default();
        let mut at = self.segment;
        for _ in 0..MOST_ELEMENTS {
            let Some(next) = self.element(at)? else { break };
            if next.id == CLUSTER {
                found.first_cluster = at;
                break;
            }
            self.take(&mut found, (at, next))?;
            let Some(len) = next.len else { break };
            at += (next.body + len) as u64;
        }
        Ok(found)
    }

    fn take(&self, found: &mut Found, (at, next): (u64, Element)) -> io::Result<()> {
        let content = match next.id {
            PLACES | INFO | TRACKS | INDEX => self.content(at, next)?,
            _ => return Ok(()),
        };
        match next.id {
            INFO => found.info = content,
            TRACKS => found.tracks = content,
            INDEX => found.index = content,
            _ => found.places.extend(places(&content)),
        }
        Ok(())
    }
}

fn places(content: &[u8]) -> Vec<(u64, u64)> {
    children(content)
        .filter_map(|(_, place)| {
            let named = number(child(place, 0x53AB)?);
            Some((named, number(child(place, 0x53AC)?)))
        })
        .collect()
}

/// Where the segment of a Matroska file begins, or `None` for another file.
pub(super) fn segment(file: &File) -> io::Result<Option<u64>> {
    let reader = Reader { file, segment: 0 };
    let Some(head) = reader.element(0)?.filter(|head| head.id == FILE) else {
        return Ok(None);
    };
    let Some(len) = head.len else { return Ok(None) };
    let at = (head.body + len) as u64;
    let segment = reader.element(at)?.filter(|found| found.id == SEGMENT);
    Ok(segment.map(|segment| at + segment.body as u64))
}

/// What the file holds around its clusters, its index included.
pub(super) fn found(file: &File, segment: u64) -> io::Result<Found> {
    let reader = Reader { file, segment };
    let mut found = reader.before_the_film()?;
    if found.index.is_empty() {
        let more = reader.named(&found, PLACES)?;
        found.places.extend(places(&more));
        found.index = reader.named(&found, INDEX)?;
    }
    Ok(found)
}

/// How many nanoseconds a tick of the clock of the file lasts.
pub(super) fn tick(info: &[u8]) -> i64 {
    let tick = child(info, 0x2A_D7B1).map_or(0, number);
    i64::try_from(tick)
        .ok()
        .filter(|tick| *tick > 0)
        .unwrap_or(1_000_000)
}

pub(super) fn read(file: &File, segment: u64) -> io::Result<Head> {
    let found = found(file, segment)?;
    let tags = Reader { file, segment }
        .named(&found, TAGS)
        .unwrap_or_default();
    let scale = u32::try_from(NANOSECONDS / tick(&found.info))
        .unwrap_or(1000)
        .max(1);
    let mut tracks = tracks(&found.tracks, scale);
    let tags = Tags {
        tags: &tags,
        tracks: &found.tracks,
    };
    tags.weigh(
        &mut tracks,
        file.metadata()?.len().saturating_sub(found.first_cluster),
    );
    let picture = tracks.iter().find(|track| track.kind == Kind::Picture);
    let picture = picture.map_or(0, |track| track.number);
    let whole = child(&found.info, 0x4489).map_or(0.0, float).round() as i64;
    let shown = tags
        .lasting(picture)
        .map(|seconds| (seconds * f64::from(scale)).round() as i64);
    Ok(Head {
        keys: keys(&found.index, picture, segment),
        lasting: believed(shown.map_or(whole, |shown| shown.min(whole))),
        first_cluster: found.first_cluster,
        tracks,
    })
}

fn keys(index: &[u8], picture: u64, segment: u64) -> Vec<Key> {
    let mut keys: Vec<Key> = children(index)
        .filter(|(id, _)| *id == 0xBB)
        .filter_map(|(_, point)| {
            let time = i64::try_from(number(child(point, 0xB3)?)).ok()?;
            let (_, place) = children(point).find(|(id, place)| {
                *id == 0xB7 && child(place, 0xF7).map(number) == Some(picture)
            })?;
            let place = segment.saturating_add(number(child(place, 0xF1)?));
            Some(Key {
                time: believed(time),
                place,
            })
        })
        .collect();
    keys.sort_unstable_by_key(|key| key.time);
    keys.dedup_by_key(|key| key.time);
    keys
}
