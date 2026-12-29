use std::fs::File;
use std::io;
use std::ops::Range;
use std::os::unix::fs::FileExt;

use crate::bytes::LARGEST_READ;
use crate::track::Sample;

const GAP: u64 = 256 << 10;

/// A sample to read, by where it sits in the file.
pub(super) struct Wanted {
    pub(super) place: u64,
    pub(super) sample: Sample,
}

/// Reads `wanted` into `buf` and gives the samples back in the order they were
/// asked for. What lies close together in the file is read in one go.
pub(super) fn gather(file: &File, wanted: &[Wanted], buf: &mut Vec<u8>) -> io::Result<Vec<Sample>> {
    let mut order: Vec<usize> = (0..wanted.len()).collect();
    order.sort_by_key(|index| wanted[*index].place);
    let mut samples: Vec<Sample> = wanted.iter().map(|wanted| wanted.sample).collect();
    let mut have = 0;
    let ends = file.metadata()?.len();
    for run in runs(&order, wanted) {
        let (place, len) = extent(&order[run.clone()], wanted);
        if place.saturating_add(len as u64) > ends || (have + len) as u64 > LARGEST_READ {
            return Err(io::Error::new(
                io::ErrorKind::UnexpectedEof,
                "samples outside of the file",
            ));
        }
        if buf.len() < have + len {
            buf.resize(have + len, 0);
        }
        file.read_exact_at(&mut buf[have..have + len], place)?;
        for index in &order[run] {
            samples[*index].at = have + (wanted[*index].place - place) as usize;
        }
        have += len;
    }
    Ok(samples)
}

fn end(wanted: &Wanted) -> u64 {
    wanted.place.saturating_add(wanted.sample.len as u64)
}

fn runs(order: &[usize], wanted: &[Wanted]) -> Vec<Range<usize>> {
    let mut runs: Vec<Range<usize>> = Vec::new();
    let mut reached = 0u64;
    for (at, index) in order.iter().enumerate() {
        let next = &wanted[*index];
        match runs
            .last_mut()
            .filter(|_| next.place <= reached.saturating_add(GAP))
        {
            Some(run) => run.end = at + 1,
            None => runs.push(at..at + 1),
        }
        reached = reached.max(end(next));
    }
    runs
}

fn extent(run: &[usize], wanted: &[Wanted]) -> (u64, usize) {
    let place = run.first().map_or(0, |index| wanted[*index].place);
    let end = run.iter().map(|index| end(&wanted[*index])).max();
    (place, (end.unwrap_or(place) - place) as usize)
}

#[cfg(test)]
mod tests;
