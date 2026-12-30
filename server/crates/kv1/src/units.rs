use crate::bytes::number;
use crate::track::{Codec, Track};

/// How many bytes say how long a unit of `track` is.
pub(crate) fn width(track: &Track) -> usize {
    let at = if track.codec == Codec::H265 { 21 } else { 4 };
    usize::from(track.config.get(at).copied().unwrap_or(3) & 3) + 1
}

/// The units of `picture`, one of `track` as its file holds it. The last is cut
/// short where the picture is.
pub(crate) fn units<'a>(track: &Track, picture: &'a [u8]) -> impl Iterator<Item = &'a [u8]> {
    let width = width(track);
    let mut rest = picture;
    std::iter::from_fn(move || {
        let (len, units) = rest.split_at_checked(width)?;
        let (unit, after) = units.split_at(units.len().min(number(len) as usize));
        rest = after;
        (!unit.is_empty()).then_some(unit)
    })
}
