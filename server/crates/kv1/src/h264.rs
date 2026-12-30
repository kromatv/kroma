//! H.264 pictures that only a decoder already under way shows, made ones it begins
//! with. What they draw is left as it is: the heads of their slices alone change.

mod bits;
mod sets;
mod slice;

use sets::Sets;

use crate::track::Track;
use crate::units::{units, width};

const KIND: u8 = 0x1F;
const SLICE: u8 = 1;
/// A slice of a picture that forgets all those before it.
const ANEW: u8 = 5;

/// `picture`, which leans on no other but that later ones lean back over, made one
/// that begins a film. `None` where a slice of it does lean on another picture, and
/// where it is half of one.
pub(crate) fn begun_anew(track: &Track, picture: &[u8]) -> Option<Vec<u8>> {
    const ROOM: usize = 64;
    let width = width(track);
    let mut sets = Sets::of(&track.config);
    let mut anew = Vec::with_capacity(picture.len() + ROOM);
    for unit in units(track, picture) {
        sets.learn(unit);
        if unit[0] & KIND == SLICE {
            put(&mut anew, width, &slice::begun_anew(&sets, unit)?)?;
        } else {
            put(&mut anew, width, unit)?;
        }
    }
    Some(anew)
}

fn put(units: &mut Vec<u8>, width: usize, unit: &[u8]) -> Option<()> {
    let len = u32::try_from(unit.len()).ok()?.to_be_bytes();
    let (over, len) = len.split_at(len.len() - width);
    if over.iter().any(|byte| *byte != 0) {
        return None;
    }
    units.extend_from_slice(len);
    units.extend_from_slice(unit);
    Some(())
}

#[cfg(test)]
mod tests;
