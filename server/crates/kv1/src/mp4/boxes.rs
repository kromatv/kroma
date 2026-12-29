use std::ops::Range;

use crate::bytes::{read, read_u32, read_u64};

/// One box of an MP4 file, by where its content sits.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) struct Found {
    pub(super) kind: [u8; 4],
    pub(super) at: usize,
    pub(super) inside: Range<usize>,
}

pub(super) fn boxes(bytes: &[u8], within: Range<usize>) -> impl Iterator<Item = Found> + '_ {
    let mut at = within.start;
    let end = within.end.min(bytes.len());
    std::iter::from_fn(move || {
        let found = one(bytes, at, end)?;
        at = found.inside.end;
        Some(found)
    })
}

fn one(bytes: &[u8], at: usize, limit: usize) -> Option<Found> {
    let kind = read(bytes, at + 4)?;
    let (body, end) = edges(bytes, at, limit)?;
    (body <= end && end <= limit).then_some(Found {
        kind,
        at,
        inside: body..end,
    })
}

// Where the content of the box at `at` begins and ends.
fn edges(bytes: &[u8], at: usize, limit: usize) -> Option<(usize, usize)> {
    match read_u32(bytes, at)? {
        0 => Some((at + 8, limit)),
        1 => {
            let len = usize::try_from(read_u64(bytes, at + 8)?).ok()?;
            Some((at + 16, at.checked_add(len)?))
        }
        len => Some((at + 8, at.checked_add(len as usize)?)),
    }
}

/// The content of the box reached by one name after another.
pub(super) fn inside<'a>(bytes: &'a [u8], path: &[&[u8; 4]]) -> Option<&'a [u8]> {
    path.iter().try_fold(bytes, |content, name| {
        let found = boxes(content, 0..content.len()).find(|found| found.kind == **name)?;
        content.get(found.inside)
    })
}

/// The box named `name` with its head, as another file can hold it.
pub(super) fn whole<'a>(bytes: &'a [u8], name: &[u8; 4]) -> Option<&'a [u8]> {
    let found = boxes(bytes, 0..bytes.len()).find(|found| found.kind == *name)?;
    bytes.get(found.at..found.inside.end)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn found(bytes: &[u8]) -> Vec<([u8; 4], Range<usize>)> {
        let all = boxes(bytes, 0..bytes.len());
        all.map(|found| (found.kind, found.inside)).collect()
    }

    #[test]
    fn a_box_says_how_long_it_is_in_four_bytes_or_in_eight() {
        let bytes = b"\0\0\0\x0aonceab\0\0\0\x01long\0\0\0\0\0\0\0\x12cd";

        assert_eq!(found(bytes), [(*b"once", 8..10), (*b"long", 26..28)]);
    }

    #[test]
    fn a_box_of_no_length_goes_on_to_the_end() {
        assert_eq!(found(b"\0\0\0\0lastabcd"), [(*b"last", 8..12)]);
    }

    #[test]
    fn a_box_longer_than_what_it_is_in_is_none() {
        assert_eq!(found(b"\0\0\0\x20biggab"), []);
        assert_eq!(found(b"\0\0\0\x01wide\xFF\xFF\xFF\xFF\xFF\xFF\xFF\xFF"), []);
        assert_eq!(found(b"\0\0\0\x01cut"), []);
    }
}
