use crate::bytes::number;
use crate::h264;
use crate::track::{Codec, Track};
use crate::units::{units, width};

const H264_SETS: [u8; 2] = [7, 8];
const H264_IDR: u8 = 5;
const H265_SETS: [u8; 3] = [32, 33, 34];

/// Whether `picture`, as its file holds it, comes with the sets it is decoded
/// by. Only the start of it is looked at.
pub(crate) fn stands_alone(track: &Track, picture: &[u8]) -> bool {
    match track.codec {
        Codec::H264 => units(track, picture).any(|unit| H264_SETS.contains(&(unit[0] & 0x1F))),
        Codec::H265 => units(track, picture).any(|unit| H265_SETS.contains(&(unit[0] >> 1 & 0x3F))),
        _ => true,
    }
}

/// Whether a decoder may be started at `picture` with all that follows it. An
/// H.264 one may not be where later pictures lean on some before it, which every
/// other codec has its decoders leave out by themselves.
pub(crate) fn starts_anew(track: &Track, picture: &[u8]) -> bool {
    track.codec != Codec::H264 || units(track, picture).any(|unit| unit[0] & 0x1F == H264_IDR)
}

/// Whether [`begin_anew`] makes `picture` one that begins a film, by the start of
/// it.
pub(crate) fn can_begin_anew(track: &Track, picture: &[u8]) -> bool {
    track.codec != Codec::H264 || h264::begun_anew(track, picture).is_some()
}

/// Makes `picture`, which others that lean back may come after, one that begins a
/// film. A decoder then shows all those before it first.
pub(crate) fn begin_anew(track: &Track, picture: &mut Vec<u8>) {
    match track.codec {
        Codec::H264 if !starts_anew(track, picture) => {
            if let Some(anew) = h264::begun_anew(track, picture) {
                *picture = anew;
            }
        }
        Codec::H265 => splice(track, picture),
        _ => {}
    }
}

/// The same for a picture [`starts_anew`] says a decoder may be started at, and that
/// comes after others all the same.
pub(crate) fn go_on_anew(track: &Track, picture: &mut [u8]) {
    if track.codec == Codec::H265 {
        splice(track, picture);
    }
}

fn splice(track: &Track, picture: &mut [u8]) {
    const LEANED_ON: u8 = 21;
    const SPLICED: u8 = 18;
    const KIND: u8 = 0x7E;
    let width = width(track);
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

#[cfg(test)]
mod tests;
