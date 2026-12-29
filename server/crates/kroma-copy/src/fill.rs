use core::arch::asm;
use core::arch::x86_64::_mm_set1_epi8;

use crate::piece::{Piece, Two, BLOCK, LARGE, WORD};

const EVERY_BYTE: u64 = u64::from_ne_bytes([1; WORD]);

/// Writes `byte` to the `length` bytes from `to` on.
///
/// # Safety
/// `to` is writable for `length` bytes.
#[inline]
pub unsafe fn fill(to: *mut u8, byte: u8, length: usize) {
    let word = u64::from(byte) * EVERY_BYTE;
    // SAFETY: each arm writes pieces no longer than `length`.
    unsafe {
        match length {
            0 => {}
            1 => to.write(byte),
            2..=3 => both_ends(to, word as u16, length),
            4..=7 => both_ends(to, word as u32, length),
            8..=15 => both_ends(to, word, length),
            _ => in_lanes(to, byte, length),
        }
    }
}

#[inline(always)]
unsafe fn both_ends<P: Piece>(to: *mut u8, piece: P, length: usize) {
    // SAFETY: `length` holds the piece.
    unsafe {
        piece.write(to);
        piece.write(to.add(length - size_of::<P>()));
    }
}

#[inline(always)]
unsafe fn in_lanes(to: *mut u8, byte: u8, length: usize) {
    // SAFETY: each arm writes pieces no longer than `length`.
    unsafe {
        let lane = _mm_set1_epi8(byte.cast_signed());
        let pair = Two(lane, lane);
        let block = Two(pair, pair);
        match length {
            16..=32 => both_ends(to, lane, length),
            33..=64 => both_ends(to, pair, length),
            65..=128 => both_ends(to, block, length),
            129..LARGE => in_blocks(to, block, length),
            _ => in_one_instruction(to, u64::from(byte) * EVERY_BYTE, length),
        }
    }
}

unsafe fn in_blocks<P: Piece>(to: *mut u8, block: P, length: usize) {
    let last = length - BLOCK;
    let mut at = 0;
    // SAFETY: every block lies within `length`.
    unsafe {
        while at < last {
            block.write(to.add(at));
            at += BLOCK;
        }
        block.write(to.add(last));
    }
}

unsafe fn in_one_instruction(to: *mut u8, word: u64, length: usize) {
    let skipped = to.addr().wrapping_neg() % WORD;
    // SAFETY: the words end within `length`, and the direction flag is clear in
    // every call.
    unsafe {
        both_ends(to, word, length);
        asm!(
            "rep stosq",
            inout("rcx") (length - skipped) / WORD => _,
            inout("rdi") to.add(skipped) => _,
            in("rax") word,
            options(nostack, preserves_flags),
        );
    }
}

#[cfg(target_env = "musl")]
mod exported {
    use core::ffi::{c_int, c_void};

    use super::fill;

    #[unsafe(no_mangle)]
    unsafe extern "C" fn memset(to: *mut c_void, byte: c_int, length: usize) -> *mut c_void {
        // SAFETY: C's promise for memset is that of `fill`, which takes the low byte.
        unsafe { fill(to.cast(), byte as u8, length) };
        to
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LENGTHS: usize = 2100;

    #[test]
    fn a_fill_of_any_length_at_any_address_writes_those_bytes_alone() {
        for length in 0..LENGTHS {
            for start in 0..17 {
                let mut memory = vec![0x5A; LENGTHS + 40];

                // SAFETY: the range lies within `memory`.
                unsafe { fill(memory.as_mut_ptr().add(start), 0xC3, length) };

                let mut wanted = vec![0x5A; LENGTHS + 40];
                wanted[start..start + length].fill(0xC3);
                assert!(memory == wanted, "{length} bytes at {start}");
            }
        }
    }
}
