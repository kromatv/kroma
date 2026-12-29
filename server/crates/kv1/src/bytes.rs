pub(crate) fn read<const N: usize>(bytes: &[u8], at: usize) -> Option<[u8; N]> {
    bytes.get(at..)?.first_chunk().copied()
}

pub(crate) fn read_u16(bytes: &[u8], at: usize) -> Option<u16> {
    read(bytes, at).map(u16::from_be_bytes)
}

pub(crate) fn read_u32(bytes: &[u8], at: usize) -> Option<u32> {
    read(bytes, at).map(u32::from_be_bytes)
}

pub(crate) fn read_u64(bytes: &[u8], at: usize) -> Option<u64> {
    read(bytes, at).map(u64::from_be_bytes)
}

/// The number `bytes` spell, however many they are.
pub(crate) fn number(bytes: &[u8]) -> u64 {
    bytes
        .iter()
        .fold(0, |value, byte| value << 8 | u64::from(*byte))
}

/// The most that is read at once: far more than a piece of any film, and what
/// keeps a damaged one from filling the memory.
pub(crate) const LARGEST_READ: u64 = 512 << 20;

/// A time told by a file. One no film has is brought back to where sums with it
/// still hold.
pub(crate) fn believed(time: impl Into<i128>) -> i64 {
    const FARTHEST: i128 = 1 << 50;
    time.into().clamp(-FARTHEST, FARTHEST) as i64
}

/// `time`, in ticks of which a second has `from`, in ticks of which it has `to`.
pub(crate) fn rescaled(time: i64, (from, to): (u32, u32)) -> i64 {
    believed(i128::from(time) * i128::from(to) / i128::from(from.max(1)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_number_is_read_of_as_many_bytes_as_there_are() {
        assert_eq!(number(&[1, 2, 3]), 0x1_0203);
        assert_eq!(read_u16(&[0, 1, 2], 1), Some(0x102));
        assert_eq!(read_u32(&[0, 0, 1, 2], 0), Some(0x102));
        assert_eq!(read_u64(&[0, 0, 0, 0, 0, 0, 1], 0), None);
    }

    #[test]
    fn a_time_no_film_has_is_brought_back() {
        assert_eq!(believed(90_000), 90_000);
        assert_eq!(believed(i64::MAX), 1 << 50);
        assert_eq!(believed(i64::MIN), -(1 << 50));
    }

    #[test]
    fn a_time_is_told_on_another_clock() {
        assert_eq!(rescaled(90_000, (90_000, 1000)), 1000);
        assert_eq!(rescaled(-45_000, (90_000, 1000)), -500);
        assert_eq!(rescaled(3, (0, 1000)), 3000);
    }
}
