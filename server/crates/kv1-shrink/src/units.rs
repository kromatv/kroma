//! The units a picture is made of, and the bytes that keep one from looking like
//! the start of another.

/// How many bytes a unit begins with that say what it is.
pub(crate) const HEAD: usize = 2;
const STUFFED: u8 = 3;
const AT_ONCE: usize = 8;

/// The units of `picture`, each after `width` bytes that say how long it is, or
/// `None` where they do not add up to it.
pub(crate) fn units(width: usize, picture: &[u8]) -> Option<Vec<&[u8]>> {
    let mut units = Vec::new();
    let mut rest = picture;
    while !rest.is_empty() {
        let (len, after) = rest.split_at_checked(width)?;
        let len = len
            .iter()
            .fold(0, |len, byte| len << 8 | usize::from(*byte));
        let (unit, after) = after.split_at_checked(len)?;
        units.push(unit);
        rest = after;
    }
    Some(units)
}

/// Adds `unit` to a picture, after `width` bytes that say how long it is.
pub(crate) fn push(picture: &mut Vec<u8>, width: usize, unit: &[u8]) {
    let len = (unit.len() as u32).to_be_bytes();
    picture.extend_from_slice(&len[len.len() - width..]);
    picture.extend_from_slice(unit);
}

/// How many zeros follow what a unit says, for a reader to look ahead.
pub(crate) const AFTER: usize = 8;

/// What a unit says once its stuffed bytes are taken out, and `AFTER` zeros.
pub(crate) fn plain(unit: &[u8]) -> Vec<u8> {
    let mut plain = Vec::with_capacity(unit.len() + AFTER);
    let mut zeros = 0;
    for bytes in unit.chunks(AT_ONCE) {
        if zeros < 2 && has_no_zero(bytes) {
            plain.extend_from_slice(bytes);
            zeros = 0;
            continue;
        }
        for byte in bytes {
            if zeros >= 2 && *byte == STUFFED {
                zeros = 0;
                continue;
            }
            zeros = if *byte == 0 { zeros + 1 } else { 0 };
            plain.push(*byte);
        }
    }
    plain.extend_from_slice(&[0; AFTER]);
    plain
}

/// Writes `plain` at the end of `unit`, with the bytes it is to be stuffed with, and
/// answers where in it each of `ends` came to lie.
pub(crate) fn stuff(plain: &[u8], ends: &[usize], unit: &mut Vec<u8>) -> Vec<usize> {
    let begins = unit.len();
    let mut stuffed = Vec::with_capacity(ends.len());
    let mut from = 0;
    let mut zeros = 0;
    for end in ends.iter().copied().chain([plain.len()]) {
        zeros = stuff_run(&plain[from..end], zeros, unit);
        stuffed.push(unit.len() - begins);
        from = end;
    }
    stuffed.pop();
    stuffed
}

// Answers how many zeros the run ended with.
fn stuff_run(run: &[u8], before: u32, unit: &mut Vec<u8>) -> u32 {
    let mut zeros = before;
    for bytes in run.chunks(AT_ONCE) {
        if zeros < 2 && has_no_zero(bytes) {
            unit.extend_from_slice(bytes);
            zeros = 0;
            continue;
        }
        for byte in bytes {
            if zeros >= 2 && *byte <= STUFFED {
                unit.push(STUFFED);
                zeros = 0;
            }
            zeros = if *byte == 0 { zeros + 1 } else { 0 };
            unit.push(*byte);
        }
    }
    zeros
}

#[inline(always)]
fn has_no_zero(bytes: &[u8]) -> bool {
    const ONES: u64 = u64::MAX / 0xFF;
    const TOPS: u64 = ONES << 7;
    bytes.first_chunk().is_some_and(|bytes| {
        let eight = u64::from_ne_bytes(*bytes);
        eight.wrapping_sub(ONES) & !eight & TOPS == 0
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn units_are_told_apart_by_their_lengths() {
        assert_eq!(
            units(2, &[0, 1, 7, 0, 2, 8, 9]),
            Some(vec![&[7][..], &[8, 9]])
        );
        assert_eq!(units(2, &[0, 3, 7]), None);
        assert_eq!(units(4, &[0]), None);
    }

    #[test]
    fn what_was_stuffed_comes_back() {
        let zeros =
            |every: usize| (0..200).map(move |at| if at % every < 3 { 0 } else { at as u8 });
        let plains = [
            zeros(5).collect(),
            zeros(23).collect(),
            vec![0; 40],
            vec![1, 0, 0, 1],
            vec![],
        ];

        for said in plains {
            let mut unit = vec![9];
            stuff(&said, &[], &mut unit);

            assert_eq!(plain(&unit[1..]), [said, vec![0; AFTER]].concat());
            assert!(
                !unit
                    .windows(3)
                    .any(|three| three[..2] == [0, 0] && three[2] < STUFFED)
            );
        }
    }

    #[test]
    fn the_places_asked_for_are_counted_with_what_was_stuffed() {
        let mut unit = Vec::new();

        let ends = stuff(&[0, 0, 1, 5, 0, 0, 0, 7], &[2, 4, 7], &mut unit);

        assert_eq!(unit, [0, 0, 3, 1, 5, 0, 0, 3, 0, 7]);
        assert_eq!(ends, [2, 5, 9]);
    }
}
