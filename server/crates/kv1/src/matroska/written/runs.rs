use std::fs::File;
use std::io;
use std::ops::ControlFlow;
use std::os::unix::fs::FileExt;

use super::super::ebml::element;
use super::block_of;
use super::places::Place;

// A disk turns past what lies between two nearer than this sooner than it moves
// to the second.
const NEAR: u64 = 256 << 10;
const LONGEST: u64 = 4 << 20;
const FIRST_READ: u64 = 16 << 10;
const ID: u64 = 4;
const LARGEST: usize = 32 << 20;
const WIDEST: usize = 8;

pub(super) struct Reads {
    pub(super) file: File,
    pub(super) len: u64,
}

impl Reads {
    /// `len` bytes from `at`, or fewer where the file ends.
    pub(super) fn some(&self, at: u64, len: u64) -> io::Result<Vec<u8>> {
        let len = len.min(self.len.saturating_sub(at));
        let mut bytes = vec![0; usize::try_from(len).unwrap_or(0)];
        self.file.read_exact_at(&mut bytes, at)?;
        Ok(bytes)
    }

    pub(super) fn exactly(&self, at: u64, len: usize) -> io::Result<Vec<u8>> {
        if len > LARGEST {
            return Err(io::Error::other("a subtitle too large to be one"));
        }
        let mut bytes = vec![0; len];
        self.file.read_exact_at(&mut bytes, at)?;
        Ok(bytes)
    }
}

type Each<'a> = dyn FnMut(usize, &Place, Option<&[u8]>) -> io::Result<ControlFlow<()>> + 'a;

/// Gives `each` the bytes of the element at each of `places`, which are in the
/// order of the file, with none where the index does not say where in its cluster
/// it is.
pub(super) fn read(
    reads: &Reads,
    places: &[(usize, Place)],
    each: &mut Each<'_>,
) -> io::Result<()> {
    let mut left = places;
    while !left.is_empty() {
        let (run, after) = left.split_at(near(left));
        left = after;
        if give(reads, run, each)?.is_break() {
            break;
        }
    }
    Ok(())
}

fn give(reads: &Reads, run: &[(usize, Place)], each: &mut Each<'_>) -> io::Result<ControlFlow<()>> {
    let bytes = held(reads, run)?;
    for (nth, place) in run {
        let group = at(place).map(|at| bytes.group(reads, (at, place.track)));
        if each(*nth, place, group.transpose()?.as_deref())?.is_break() {
            return Ok(ControlFlow::Break(()));
        }
    }
    Ok(ControlFlow::Continue(()))
}

// Where the content of its cluster would begin if the length of the cluster took
// no byte.
fn at(place: &Place) -> Option<u64> {
    Some(
        place
            .cluster
            .saturating_add(ID)
            .saturating_add(place.inside?),
    )
}

// How many of `places` are read at once.
fn near(places: &[(usize, Place)]) -> usize {
    let first = at(&places[0].1);
    let pairs = places.windows(2).take_while(|pair| {
        let (Some(first), Some(one), Some(next)) = (first, at(&pair[0].1), at(&pair[1].1)) else {
            return false;
        };
        next >= one && next - one < NEAR && next.saturating_sub(first) < LONGEST
    });
    pairs.count() + 1
}

struct Held {
    from: u64,
    bytes: Vec<u8>,
}

fn held(reads: &Reads, run: &[(usize, Place)]) -> io::Result<Held> {
    let ends = run.first().zip(run.last());
    let Some((from, last)) = ends.and_then(|(one, last)| at(&one.1).zip(at(&last.1))) else {
        return Ok(Held {
            from: 0,
            bytes: Vec::new(),
        });
    };
    Ok(Held {
        from,
        bytes: reads.some(from, last.saturating_sub(from) + FIRST_READ)?,
    })
}

impl Held {
    // The length of a cluster takes one to eight bytes, and the index leaves out how
    // many: what is at the place says it by being a block of the track.
    fn group(&self, reads: &Reads, (at, track): (u64, u64)) -> io::Result<Vec<u8>> {
        let start = usize::try_from(at.saturating_sub(self.from)).unwrap_or(usize::MAX);
        let bytes = self.bytes.get(start..).unwrap_or_default();
        let found = (1..=WIDEST).find_map(|width| {
            let there = bytes.get(width..)?;
            block_of(there, track).and_then(|_| Some((width, element(there, 0)?.end())))
        });
        let Some((width, len)) = found else {
            return Ok(Vec::new());
        };
        match bytes.get(width..width.saturating_add(len)) {
            Some(whole) => Ok(whole.to_vec()),
            None => reads.exactly(at + width as u64, len),
        }
    }
}
