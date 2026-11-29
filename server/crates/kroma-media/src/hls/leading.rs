use std::ops::Range;

use super::boxes::{Child, children, first, read_u32, reduce, top, write_u32};
use super::covered::Answer;
use super::retime::retimed;

const BASE_DATA_OFFSET: u32 = 0x00_0001;
const BASE_IS_MOOF: u32 = 0x02_0000;
const DATA_OFFSET: u32 = 0x00_0001;
const FIRST_SAMPLE_FLAGS: u32 = 0x00_0004;
const EVERY_SAMPLE_FIELD: u32 = 0x00_0f00;
const NON_SYNC: u32 = 0x01_0000;
const FLAGS: u32 = 0x00ff_ffff;
const ENTRIES_AT: usize = 12;
const ENTRY: usize = 16;

#[derive(Clone, Copy)]
struct Sample {
    duration: u32,
    size: u32,
    flags: u32,
    offset: u32,
}

impl Sample {
    fn fields(&self) -> [u32; 4] {
        [self.duration, self.size, self.flags, self.offset]
    }

    fn presented(&self, decoded: i64, version: u8) -> i64 {
        let offset = match version {
            1 => i64::from(i32::from_be_bytes(self.offset.to_be_bytes())),
            _ => i64::from(self.offset),
        };
        decoded + offset
    }
}

struct Track {
    traf: Child,
    trun: Child,
    data: usize,
}

struct Plan {
    moof: Child,
    mdat: Child,
    tracks: Vec<Track>,
    at: usize,
    kept: Vec<Sample>,
    removed: Vec<Range<usize>>,
}

impl Plan {
    fn losing(&self) -> &Track {
        &self.tracks[self.at]
    }

    fn entries(&self) -> Range<usize> {
        let trun = &self.losing().trun;
        trun.body + ENTRIES_AT..trun.inner().end
    }

    fn fewer_entry_bytes(&self) -> usize {
        self.entries().len() - self.kept.len() * ENTRY
    }

    fn removed_before(&self, at: usize) -> usize {
        self.removed
            .iter()
            .filter(|range| range.end <= at)
            .map(Range::len)
            .sum()
    }

    fn removed_bytes(&self) -> usize {
        self.removed_before(usize::MAX)
    }

    fn sound(&self, segment: &[u8]) -> bool {
        let track = self.losing();
        let sized = [&self.moof, &self.mdat, &track.traf, &track.trun]
            .into_iter()
            .all(|parent| read_u32(segment, parent.start).is_some_and(|size| size > 1));
        sized && self.laid_out()
    }

    fn laid_out(&self) -> bool {
        let end = self.mdat.inner().end;
        let fits = self.removed.last().is_none_or(|last| last.end <= end);
        let apart = self.tracks.iter().all(|track| {
            track.data >= self.mdat.body
                && !self.removed.iter().any(|range| range.contains(&track.data))
        });
        fits && apart
    }
}

pub(super) fn served(segment: Vec<u8>, idx: Option<u64>, answer: Option<&Answer>) -> Vec<u8> {
    let opening = answer.map_or(0, |answer| answer.first);
    let segment = if idx == Some(opening) {
        without_leading_pictures(segment)
    } else {
        segment
    };
    retimed(segment, idx.and(answer.map(|answer| &answer.shift)))
}

fn without_leading_pictures(segment: Vec<u8>) -> Vec<u8> {
    match plan(&segment) {
        Some(plan) => rebuilt(&segment, &plan),
        None => segment,
    }
}

fn plan(segment: &[u8]) -> Option<Plan> {
    let moof = only(segment, 0..segment.len(), b"moof")?;
    let mdat = top(segment, b"mdat").filter(|mdat| mdat.start >= moof.inner().end)?;
    let tracks = tracks(segment, &moof)?;
    let (at, samples, leading) = tracks
        .iter()
        .enumerate()
        .find_map(|(at, track)| leading_of(segment, at, track))?;
    let plan = Plan {
        removed: removed(&tracks[at], &samples, &leading),
        kept: folded(&samples, &leading),
        moof,
        mdat,
        tracks,
        at,
    };
    plan.sound(segment).then_some(plan)
}

fn only(segment: &[u8], within: Range<usize>, kind: &[u8; 4]) -> Option<Child> {
    let mut found = children(segment, within).filter(|child| &child.kind == kind);
    let child = found.next()?;
    found.next().is_none().then_some(child)
}

fn tracks(segment: &[u8], moof: &Child) -> Option<Vec<Track>> {
    children(segment, moof.inner())
        .filter(|child| &child.kind == b"traf")
        .map(|traf| track(segment, moof, traf))
        .collect()
}

fn track(segment: &[u8], moof: &Child, traf: Child) -> Option<Track> {
    moof_based(segment, &traf)?;
    let trun = only(segment, traf.inner(), b"trun")?;
    (flags(segment, &trun)? & DATA_OFFSET != 0).then_some(())?;
    let offset = usize::try_from(read_u32(segment, trun.body + 8)?).ok()?;
    Some(Track {
        traf,
        trun,
        data: moof.start.checked_add(offset)?,
    })
}

fn moof_based(segment: &[u8], traf: &Child) -> Option<()> {
    let tfhd = flags(segment, &first(segment, traf, b"tfhd")?)?;
    (tfhd & BASE_IS_MOOF != 0 && tfhd & BASE_DATA_OFFSET == 0).then_some(())
}

fn flags(segment: &[u8], full_box: &Child) -> Option<u32> {
    read_u32(segment, full_box.body).map(|word| word & FLAGS)
}

fn leading_of(
    segment: &[u8],
    at: usize,
    track: &Track,
) -> Option<(usize, Vec<Sample>, Vec<usize>)> {
    let samples = samples(segment, &track.trun)?;
    let leading = leading(&samples, track.trun.version(segment));
    (!leading.is_empty()).then_some((at, samples, leading))
}

fn samples(segment: &[u8], trun: &Child) -> Option<Vec<Sample>> {
    let (start, count) = entries(segment, trun)?;
    (0..count)
        .map(|index| sample(segment, start + index * ENTRY))
        .collect()
}

fn entries(segment: &[u8], trun: &Child) -> Option<(usize, usize)> {
    let every = every_field(flags(segment, trun)?);
    let count = usize::try_from(read_u32(segment, trun.body + 4)?).ok()?;
    let start = trun.body + ENTRIES_AT;
    let end = start.checked_add(count.checked_mul(ENTRY)?)?;
    (every && end == trun.inner().end).then_some((start, count))
}

fn every_field(flags: u32) -> bool {
    flags & EVERY_SAMPLE_FIELD == EVERY_SAMPLE_FIELD && flags & FIRST_SAMPLE_FLAGS == 0
}

fn sample(segment: &[u8], at: usize) -> Option<Sample> {
    Some(Sample {
        duration: read_u32(segment, at)?,
        size: read_u32(segment, at + 4)?,
        flags: read_u32(segment, at + 8)?,
        offset: read_u32(segment, at + 12)?,
    })
}

fn leading(samples: &[Sample], version: u8) -> Vec<usize> {
    let Some(key) = samples.first().filter(|key| key.flags & NON_SYNC == 0) else {
        return Vec::new();
    };
    let shown = key.presented(0, version);
    let mut decoded = 0;
    let mut leading = Vec::new();
    for (index, pair) in samples.windows(2).enumerate() {
        decoded += i64::from(pair[0].duration);
        if pair[1].flags & NON_SYNC == 0 {
            break;
        }
        if pair[1].presented(decoded, version) < shown {
            leading.push(index + 1);
        }
    }
    leading
}

fn removed(track: &Track, samples: &[Sample], leading: &[usize]) -> Vec<Range<usize>> {
    let mut at = track.data;
    let mut removed = Vec::new();
    for (index, sample) in samples.iter().enumerate() {
        let end = at.saturating_add(usize::try_from(sample.size).unwrap_or(usize::MAX));
        if leading.contains(&index) {
            removed.push(at..end);
        }
        at = end;
    }
    removed
}

fn folded(samples: &[Sample], leading: &[usize]) -> Vec<Sample> {
    let mut kept: Vec<Sample> = Vec::with_capacity(samples.len());
    for (index, sample) in samples.iter().enumerate() {
        match kept.last_mut() {
            Some(last) if leading.contains(&index) => {
                last.duration = last.duration.saturating_add(sample.duration);
            }
            _ => kept.push(*sample),
        }
    }
    kept
}

fn rebuilt(segment: &[u8], plan: &Plan) -> Vec<u8> {
    let mut head = segment.to_vec();
    resized(&mut head, plan);
    readdressed(&mut head, plan);
    spliced(&head, plan)
}

fn resized(head: &mut [u8], plan: &Plan) {
    let fewer = plan.fewer_entry_bytes();
    let track = plan.losing();
    for parent in [&plan.moof, &track.traf, &track.trun] {
        reduce(head, (parent.start, 0), fewer);
    }
    reduce(head, (plan.mdat.start, 0), plan.removed_bytes());
    let count = u32::try_from(plan.kept.len()).unwrap_or(u32::MAX);
    write_u32(head, track.trun.body + 4, count);
}

fn readdressed(head: &mut [u8], plan: &Plan) {
    let moved = plan.moof.start + plan.fewer_entry_bytes();
    for track in &plan.tracks {
        let offset = track
            .data
            .saturating_sub(moved + plan.removed_before(track.data));
        write_u32(
            head,
            track.trun.body + 8,
            u32::try_from(offset).unwrap_or(u32::MAX),
        );
    }
}

fn spliced(head: &[u8], plan: &Plan) -> Vec<u8> {
    let entries = plan.entries();
    let mut out = Vec::with_capacity(head.len());
    out.extend_from_slice(head.get(..entries.start).unwrap_or_default());
    out.extend(
        plan.kept
            .iter()
            .flat_map(Sample::fields)
            .flat_map(u32::to_be_bytes),
    );
    let mut at = entries.end;
    for range in &plan.removed {
        out.extend_from_slice(head.get(at..range.start).unwrap_or_default());
        at = range.end;
    }
    out.extend_from_slice(head.get(at..).unwrap_or_default());
    out
}

#[cfg(test)]
mod testing;

#[cfg(test)]
mod tests;
