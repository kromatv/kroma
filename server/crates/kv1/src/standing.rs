use crate::bytes::number;
use crate::track::{Codec, Track};

const H264_SETS: [u8; 2] = [7, 8];
const H264_IDR: u8 = 5;
const H265_SETS: [u8; 3] = [32, 33, 34];

/// Whether `picture`, as its file holds it, comes with the sets it is decoded
/// by. Only the start of it is looked at.
pub(crate) fn stands_alone(track: &Track, picture: &[u8]) -> bool {
    match track.codec {
        Codec::H264 => units(track, 4, picture).any(|head| H264_SETS.contains(&(head & 0x1F))),
        Codec::H265 => {
            units(track, 21, picture).any(|head| H265_SETS.contains(&(head >> 1 & 0x3F)))
        }
        _ => true,
    }
}

/// Whether a decoder may be started at `picture` with all that follows it. An
/// H.264 one may not be where later pictures lean on some before it, which every
/// other codec has its decoders leave out by themselves.
pub(crate) fn starts_anew(track: &Track, picture: &[u8]) -> bool {
    track.codec != Codec::H264 || units(track, 4, picture).any(|head| head & 0x1F == H264_IDR)
}

// The first byte of each unit, whose sizes are as wide as the byte `at` of what
// the track is decoded by says.
fn units<'a>(track: &Track, at: usize, picture: &'a [u8]) -> impl Iterator<Item = u8> + 'a {
    let width = width(track, at);
    let mut rest = picture;
    std::iter::from_fn(move || {
        let (len, unit) = rest.split_at_checked(width)?;
        let head = *unit.first()?;
        rest = unit.get(number(len) as usize..).unwrap_or_default();
        Some(head)
    })
}

/// Makes `picture`, which others that lean back may come after, one that begins a
/// film. A decoder then shows all those before it first.
pub(crate) fn begin_anew(track: &Track, picture: &mut [u8]) {
    const LEANED_ON: u8 = 21;
    const SPLICED: u8 = 18;
    const KIND: u8 = 0x7E;
    if track.codec != Codec::H265 {
        return;
    }
    let width = width(track, 21);
    let mut rest = picture;
    while let Some((len, unit)) = rest.split_at_mut_checked(width) {
        let len = number(len) as usize;
        if let Some(head) = unit
            .first_mut()
            .filter(|head| **head >> 1 & 0x3F == LEANED_ON)
        {
            *head = *head & !KIND | SPLICED << 1;
        }
        rest = unit.get_mut(len..).unwrap_or_default();
    }
}

// How many bytes say how long a unit is.
fn width(track: &Track, at: usize) -> usize {
    usize::from(track.config.get(at).copied().unwrap_or(3) & 3) + 1
}

#[cfg(test)]
mod tests;
