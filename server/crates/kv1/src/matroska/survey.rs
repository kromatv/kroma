//! What the index of a film would say, for a file that holds none.

use std::io;

use super::reads::Reads;
use super::ticks;
use super::walk::Walk;
use crate::index::Index;
use crate::track::{Key, Track};

/// Goes through the film from the cluster at `first`, by the head of each up to the
/// first key it holds. `None` once `goes_on` says no.
pub(super) fn survey(
    reads: &Reads,
    (first, picture): (u64, &Track),
    goes_on: &mut dyn FnMut() -> bool,
) -> io::Result<Option<Index>> {
    let mut walk = Walk::new(reads, first);
    let mut keys = Vec::new();
    let mut last = first;
    while let Some(step) = walk.next()? {
        if !goes_on() {
            return Ok(None);
        }
        if step.track != picture.number {
            continue;
        }
        last = step.cluster;
        if walk.is_key(&step)? {
            keys.push(Key {
                time: step.time,
                place: step.cluster,
            });
            walk.leave_cluster();
        }
    }
    let lasting = end_of_last_picture(&mut Walk::new(reads, last), picture)?;
    Ok(Some(Index::new(keys, lasting)))
}

/// How much sooner than `key` the first of the pictures that come after it is shown.
pub(super) fn leading(reads: &Reads, (key, picture): (Key, &Track)) -> io::Result<i64> {
    let mut walk = Walk::new(reads, key.place);
    let mut shown: Option<(i64, i64)> = None;
    while let Some(step) = walk.next()? {
        if step.track != picture.number {
            continue;
        }
        shown = match shown {
            None if step.time >= key.time && walk.is_key(&step)? => Some((step.time, step.time)),
            Some((key, _)) if step.time > key => break,
            Some((key, first)) => Some((key, first.min(step.time))),
            None => None,
        };
    }
    Ok(shown.map_or(0, |(key, first)| key - first))
}

fn end_of_last_picture(walk: &mut Walk<'_>, picture: &Track) -> io::Result<i64> {
    let mut last = 0;
    while let Some(step) = walk.next()? {
        if step.track == picture.number {
            last = last.max(step.time);
        }
    }
    Ok(last + ticks(picture.lasting, picture.scale).max(1))
}

#[cfg(test)]
mod tests;
