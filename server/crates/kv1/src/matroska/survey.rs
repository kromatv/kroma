//! What the index of a film would say, for a file that holds none.

use std::io;

use super::reads::Reads;
use super::ticks;
use super::walk::Walk;
use crate::index::Index;
use crate::source::Chosen;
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
    let shown = time_of(&mut walk, (key, picture))?;
    let mut first = shown;
    while let Some(step) = walk.next()? {
        if step.track != picture.number {
            continue;
        }
        if step.time > shown {
            break;
        }
        first = first.min(step.time);
    }
    Ok(shown - first)
}

/// When the first sample of each track of sound that comes after `key` is heard, or
/// `None` for one that has none before a second more of pictures.
pub(super) fn heard_from(
    reads: &Reads,
    (key, chosen): (Key, &Chosen<'_>),
) -> io::Result<Vec<Option<i64>>> {
    let mut walk = Walk::new(reads, key.place);
    let shown = time_of(&mut walk, (key, chosen.picture))?;
    let until = shown + i64::from(chosen.picture.scale);
    let mut first = vec![None; chosen.sounds.len()];
    while let Some(step) = walk.next()? {
        if step.track == chosen.picture.number && step.time > until {
            break;
        }
        for (sound, first) in chosen.sounds.iter().zip(&mut first) {
            if sound.number == step.track {
                first.get_or_insert(step.time - sound.late);
            }
        }
        if first.iter().all(Option::is_some) {
            break;
        }
    }
    Ok(first)
}

// When the picture of `key` is shown, with `walk` left right after it.
fn time_of(walk: &mut Walk<'_>, (key, picture): (Key, &Track)) -> io::Result<i64> {
    while let Some(step) = walk.next()? {
        if step.track == picture.number && step.time >= key.time && walk.is_key(&step)? {
            return Ok(step.time);
        }
    }
    Ok(key.time)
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
