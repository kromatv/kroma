use super::boxes::{Child, read_u32, top, write_u32};
use super::fragment::{Track, flags, only, tracks};
use super::params::{Config, Sets, with_ref_idc};

const FIRST_SAMPLE_FLAGS: u32 = 0x00_0004;
const DURATION: u32 = 0x00_0100;
const SIZE: u32 = 0x00_0200;
const SAMPLE_FLAGS: u32 = 0x00_0400;
const COMPOSITION: u32 = 0x00_0800;
const NON_SYNC: u32 = 0x01_0000;
const ENTRIES_AT: usize = 12;

struct Entry {
    size: usize,
    size_at: usize,
    sync: bool,
}

struct Run {
    start: usize,
    width: usize,
    size: usize,
    flags: Option<usize>,
    first: Option<u32>,
}

impl Run {
    fn entry(&self, segment: &[u8], index: usize) -> Option<Entry> {
        let at = self.start + index * self.width;
        let flags = match self.flags {
            Some(field) => Some(read_u32(segment, at + field)?),
            None => self.first.filter(|_| index == 0),
        };
        Some(Entry {
            size: usize::try_from(read_u32(segment, at + self.size)?).ok()?,
            size_at: at + self.size,
            sync: flags.is_some_and(|flags| flags & NON_SYNC == 0),
        })
    }
}

struct Insert {
    at: usize,
    size_at: usize,
    bytes: Vec<u8>,
}

struct Walk {
    carried: Sets,
    inserts: Vec<Insert>,
    stamps: Vec<(usize, u8)>,
    at: usize,
}

impl Walk {
    fn step(&mut self, segment: &[u8], config: &Config, entry: &Entry) -> Option<()> {
        let end = self.at.checked_add(entry.size)?;
        let mut access = config.access(segment.get(self.at..end)?);
        config.stamp(&mut self.carried, &mut access);
        let bytes = config.restating(&self.carried, &access);
        if (entry.sync || access.keyframe) && !bytes.is_empty() {
            self.inserts.push(Insert {
                at: self.at + access.opening,
                size_at: entry.size_at,
                bytes,
            });
        }
        if let Some(stamp) = access.stamp {
            let at = self.at;
            self.stamps
                .extend(access.picture_sets.iter().map(|set| (at + set, stamp)));
        }
        self.carried.carry(&access);
        self.at = end;
        Some(())
    }
}

struct Frame {
    mdat: Child,
    tracks: Vec<Track>,
}

pub(super) fn restated(segment: Vec<u8>, config: &Config, before: &Sets) -> (Vec<u8>, Sets) {
    let Some(walk) = walk(&segment, config, before) else {
        return (segment, before.clone());
    };
    let Some(frame) = frame(&segment, &walk.inserts) else {
        return (segment, walk.carried);
    };
    let segment = stamped(segment, &walk.stamps);
    if walk.inserts.is_empty() {
        return (segment, walk.carried);
    }
    (rebuilt(segment, &frame, &walk.inserts), walk.carried)
}

pub(super) fn carried(segment: &[u8], config: &Config, before: Sets) -> Sets {
    walk(segment, config, &before).map_or(before, |walk| walk.carried)
}

fn walk(segment: &[u8], config: &Config, before: &Sets) -> Option<Walk> {
    let (video, entries) = video(segment, config)?;
    let mut walk = Walk {
        carried: before.clone(),
        inserts: Vec::new(),
        stamps: Vec::new(),
        at: video.data,
    };
    for entry in &entries {
        walk.step(segment, config, entry)?;
    }
    Some(walk)
}

fn video(segment: &[u8], config: &Config) -> Option<(Track, Vec<Entry>)> {
    let moof = only(segment, 0..segment.len(), b"moof")?;
    let video = tracks(segment, &moof)?
        .into_iter()
        .find(|track| track.id(segment) == Some(config.track))?;
    let entries = entries(segment, &video.trun)?;
    Some((video, entries))
}

fn entries(segment: &[u8], trun: &Child) -> Option<Vec<Entry>> {
    let run = run(segment, trun)?;
    let count = usize::try_from(read_u32(segment, trun.body + 4)?).ok()?;
    let end = count.checked_mul(run.width)?.checked_add(run.start)?;
    (end == trun.inner().end).then_some(())?;
    (0..count).map(|index| run.entry(segment, index)).collect()
}

fn run(segment: &[u8], trun: &Child) -> Option<Run> {
    let flags = flags(segment, trun)?;
    let field = |bit: u32| if flags & bit != 0 { 4 } else { 0 };
    let first = match flags & FIRST_SAMPLE_FLAGS {
        0 => None,
        _ => Some(read_u32(segment, trun.body + ENTRIES_AT)?),
    };
    (flags & SIZE != 0).then(|| Run {
        start: trun.body + ENTRIES_AT + field(FIRST_SAMPLE_FLAGS),
        width: [DURATION, SIZE, SAMPLE_FLAGS, COMPOSITION]
            .map(field)
            .iter()
            .sum(),
        size: field(DURATION),
        flags: (flags & SAMPLE_FLAGS != 0).then(|| field(DURATION) + 4),
        first,
    })
}

fn stamped(mut segment: Vec<u8>, stamps: &[(usize, u8)]) -> Vec<u8> {
    for (at, stamp) in stamps {
        if let Some(header) = segment.get_mut(*at) {
            *header = with_ref_idc(*header, *stamp);
        }
    }
    segment
}

fn rebuilt(mut segment: Vec<u8>, frame: &Frame, inserts: &[Insert]) -> Vec<u8> {
    for insert in inserts {
        grow(&mut segment, insert.size_at, insert.bytes.len());
    }
    grow(
        &mut segment,
        frame.mdat.start,
        inserted(inserts, usize::MAX),
    );
    for track in &frame.tracks {
        grow(
            &mut segment,
            track.trun.body + 8,
            inserted(inserts, track.data),
        );
    }
    spliced(&segment, inserts)
}

fn frame(segment: &[u8], inserts: &[Insert]) -> Option<Frame> {
    let moof = only(segment, 0..segment.len(), b"moof")?;
    let mdat = top(segment, b"mdat").filter(|mdat| mdat.start >= moof.inner().end)?;
    let sized = read_u32(segment, mdat.start).is_some_and(|size| size > 1);
    let inside = inserts
        .iter()
        .all(|insert| (mdat.body..=mdat.inner().end).contains(&insert.at));
    let tracks = tracks(segment, &moof)?;
    (sized && inside).then_some(Frame { mdat, tracks })
}

fn inserted(inserts: &[Insert], before: usize) -> usize {
    inserts
        .iter()
        .filter(|insert| insert.at < before)
        .map(|insert| insert.bytes.len())
        .sum()
}

fn grow(segment: &mut [u8], at: usize, by: usize) {
    let grown = u32::try_from(by)
        .ok()
        .zip(read_u32(segment, at))
        .and_then(|(by, value)| value.checked_add(by));
    if let Some(value) = grown {
        write_u32(segment, at, value);
    }
}

fn spliced(segment: &[u8], inserts: &[Insert]) -> Vec<u8> {
    let mut out = Vec::with_capacity(segment.len() + inserted(inserts, usize::MAX));
    let mut at = 0;
    for insert in inserts {
        out.extend_from_slice(segment.get(at..insert.at).unwrap_or_default());
        out.extend_from_slice(&insert.bytes);
        at = insert.at;
    }
    out.extend_from_slice(segment.get(at..).unwrap_or_default());
    out
}

#[cfg(test)]
mod tests;
