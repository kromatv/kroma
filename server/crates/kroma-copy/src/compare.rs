use core::cmp::Ordering;

/// Which of two pieces of memory comes first, byte by byte.
///
/// # Safety
/// `left` and `right` are readable for `length` bytes.
#[inline]
pub unsafe fn compare(left: *const u8, right: *const u8, length: usize) -> Ordering {
    // SAFETY: each arm reads no further than `length`.
    unsafe {
        match length {
            0..=3 => in_steps::<u8>(left, right, length),
            4..=7 => in_steps::<u32>(left, right, length),
            _ => in_steps::<u64>(left, right, length),
        }
    }
}

/// Compares one `N` at a time, the last of them ending with `length`.
#[inline(always)]
unsafe fn in_steps<N: Sorted>(left: *const u8, right: *const u8, length: usize) -> Ordering {
    let Some(last) = length.checked_sub(size_of::<N>()) else {
        return Ordering::Equal;
    };
    let mut at = 0;
    // SAFETY: an `N` starts at `last` at the latest, so it ends within `length`.
    unsafe {
        while at < last {
            let (one, other) = (N::read(left.add(at)), N::read(right.add(at)));
            if one != other {
                return one.cmp(&other);
            }
            at += size_of::<N>();
        }
        N::read(left.add(last)).cmp(&N::read(right.add(last)))
    }
}

/// A number that sorts as its bytes do in memory.
trait Sorted: Ord {
    /// # Safety
    /// `from` is readable for the size of the number.
    unsafe fn read(from: *const u8) -> Self;
}

macro_rules! sorted {
    ($($number:ty),*) => {$(
        impl Sorted for $number {
            #[inline(always)]
            unsafe fn read(from: *const u8) -> Self {
                // SAFETY: the caller's promise.
                Self::from_be(unsafe { from.cast::<Self>().read_unaligned() })
            }
        }
    )*};
}

sorted!(u8, u32, u64);

#[cfg(target_env = "musl")]
mod exported {
    use core::ffi::{c_int, c_void};

    use super::compare;

    #[unsafe(no_mangle)]
    unsafe extern "C" fn memcmp(left: *const c_void, right: *const c_void, length: usize) -> c_int {
        // SAFETY: C's promise for memcmp is that of `compare`.
        unsafe { compare(left.cast(), right.cast(), length) as c_int }
    }

    #[unsafe(no_mangle)]
    unsafe extern "C" fn bcmp(left: *const c_void, right: *const c_void, length: usize) -> c_int {
        // SAFETY: C's promise for bcmp is that of memcmp.
        unsafe { memcmp(left, right, length) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LENGTHS: usize = 200;

    fn ordered(left: &[u8], right: &[u8]) -> Ordering {
        assert_eq!(left.len(), right.len());
        // SAFETY: both slices are readable for their length.
        unsafe { compare(left.as_ptr(), right.as_ptr(), left.len()) }
    }

    #[test]
    fn equal_pieces_of_any_length_are_equal_whatever_follows_them() {
        for length in 0..LENGTHS {
            for start in 0..17 {
                let mut left = vec![7; start + length + 1];
                let mut right = left.clone();
                left[start + length] = 1;
                right[start + length] = 2;

                let order = ordered(&left[start..start + length], &right[start..start + length]);

                assert_eq!(order, Ordering::Equal, "{length} bytes at {start}");
            }
        }
    }

    #[test]
    fn the_first_byte_that_differs_decides_whatever_the_later_ones_say() {
        for length in 1..LENGTHS {
            for at in 0..length {
                let mut left = vec![0x7F; length];
                let mut right = left.clone();
                left[at] = 0x10;
                right[at] = 0xF0;
                left[at + 1..].fill(0xFF);
                right[at + 1..].fill(0);

                assert_eq!(ordered(&left, &right), Ordering::Less, "{at} of {length}");
                assert_eq!(ordered(&right, &left), Ordering::Greater, "{at} of {length}");
            }
        }
    }
}
