use core::arch::asm;
use core::arch::x86_64::__m128i;

use crate::piece::{Block, Piece, Two, BLOCK, LARGE, WORD};

/// Copies `length` bytes from `from` to `to`. The two may overlap.
///
/// # Safety
/// `from` is readable and `to` writable for `length` bytes.
#[inline]
pub unsafe fn transfer(to: *mut u8, from: *const u8, length: usize) {
    // SAFETY: each arm takes pieces no longer than `length`.
    unsafe {
        match length {
            0 => {}
            1 => to.write(from.read()),
            2..=3 => both_ends::<u16>(to, from, length),
            4..=7 => both_ends::<u32>(to, from, length),
            8..=15 => both_ends::<u64>(to, from, length),
            _ => in_lanes(to, from, length),
        }
    }
}

#[inline(always)]
unsafe fn in_lanes(to: *mut u8, from: *const u8, length: usize) {
    // SAFETY: each arm takes pieces no longer than `length`.
    unsafe {
        match length {
            16..=32 => both_ends::<__m128i>(to, from, length),
            33..=64 => both_ends::<Two<__m128i>>(to, from, length),
            65..=128 => both_ends::<Block>(to, from, length),
            _ => long(to, from, length),
        }
    }
}

/// The first bytes and the last ones, which meet or overlap in the middle.
#[inline(always)]
unsafe fn both_ends<P: Piece>(to: *mut u8, from: *const u8, length: usize) {
    let last = length - size_of::<P>();
    // SAFETY: `length` holds the piece, and both are read before either is written.
    unsafe {
        let (start, end) = (P::read(from), P::read(from.add(last)));
        start.write(to);
        end.write(to.add(last));
    }
}

unsafe fn long(to: *mut u8, from: *const u8, length: usize) {
    let ahead = to.addr().wrapping_sub(from.addr());
    let apart = to.addr().abs_diff(from.addr()) >= length;
    // SAFETY: the caller's promise. A target that starts inside the source is
    // written from its end, so that nothing is read after it was written over.
    unsafe {
        if apart && length >= LARGE {
            in_one_instruction(to, from, length);
        } else if ahead < length {
            from_the_end(to, from, length);
        } else {
            from_the_start(to, from, length);
        }
    }
}

/// Words of 8 bytes to an address that divides by 8, which is the fast case of
/// the instruction on every processor. What it leaves at each end is less.
unsafe fn in_one_instruction(to: *mut u8, from: *const u8, length: usize) {
    let skipped = to.addr().wrapping_neg() % WORD;
    // SAFETY: the two lie apart, the words end within `length`, and the
    // direction flag is clear in every call.
    unsafe {
        both_ends::<u64>(to, from, length);
        asm!(
            "rep movsq",
            inout("rcx") (length - skipped) / WORD => _,
            inout("rdi") to.add(skipped) => _,
            inout("rsi") from.add(skipped) => _,
            options(nostack, preserves_flags),
        );
    }
}

unsafe fn from_the_start(to: *mut u8, from: *const u8, length: usize) {
    let last = length - BLOCK;
    let mut at = 0;
    // SAFETY: every block lies within `length`, and the last is read before the
    // others may write over it.
    unsafe {
        let end = Block::read(from.add(last));
        while at < last {
            Block::read(from.add(at)).write(to.add(at));
            at += BLOCK;
        }
        end.write(to.add(last));
    }
}

unsafe fn from_the_end(to: *mut u8, from: *const u8, length: usize) {
    let mut at = length;
    // SAFETY: every block lies within `length`, and the first is read before the
    // others may write over it.
    unsafe {
        let start = Block::read(from);
        while at > BLOCK {
            at -= BLOCK;
            Block::read(from.add(at)).write(to.add(at));
        }
        start.write(to);
    }
}

#[cfg(target_env = "musl")]
mod exported {
    use core::ffi::c_void;

    use super::transfer;

    #[unsafe(no_mangle)]
    unsafe extern "C" fn memmove(to: *mut c_void, from: *const c_void, length: usize) -> *mut c_void {
        // SAFETY: C's promise for memmove is that of `transfer`.
        unsafe { transfer(to.cast(), from.cast(), length) };
        to
    }

    #[unsafe(no_mangle)]
    unsafe extern "C" fn memcpy(to: *mut c_void, from: *const c_void, length: usize) -> *mut c_void {
        // SAFETY: C's promise for memcpy covers that for memmove.
        unsafe { memmove(to, from, length) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LENGTHS: usize = 2100;
    const MARGIN: usize = 150;

    fn numbered(length: usize) -> Vec<u8> {
        (0..length).map(|at| (at % 251) as u8).collect()
    }

    fn moved(within: &[u8], to: usize, from: usize, length: usize) -> Vec<u8> {
        let mut memory = within.to_vec();
        let start = memory.as_mut_ptr();
        // SAFETY: both ranges lie within `memory`.
        unsafe { transfer(start.add(to), start.add(from), length) };
        memory
    }

    #[test]
    fn a_copy_of_any_length_from_and_to_any_address_moves_those_bytes_alone() {
        let memory = numbered(2 * (LENGTHS + MARGIN));
        for length in 0..LENGTHS {
            for (to, from) in (0..9).flat_map(|to| [(to, 3), (5, to)]) {
                let (to, from) = (LENGTHS + MARGIN + to, from);

                let copied = moved(&memory, to, from, length);

                let mut wanted = memory.clone();
                wanted[to..to + length].copy_from_slice(&memory[from..from + length]);
                assert!(copied == wanted, "{length} bytes from {from} to {to}");
            }
        }
    }

    #[test]
    fn pieces_that_overlap_by_any_amount_arrive_whole() {
        let memory = numbered(LENGTHS + 2 * MARGIN);
        for length in 0..LENGTHS {
            for to in 0..2 * MARGIN {
                let copied = moved(&memory, to, MARGIN, length);

                let mut wanted = memory.clone();
                wanted.copy_within(MARGIN..MARGIN + length, to);
                assert!(copied == wanted, "{length} bytes to {to}");
            }
        }
    }

    #[test]
    fn a_large_piece_arrives_whole() {
        let memory = numbered(5 << 20);

        let copied = moved(&memory, 3 << 20, 7, (2 << 20) - 9);

        let mut wanted = memory.clone();
        wanted.copy_within(7..(2 << 20) - 2, 3 << 20);
        assert!(copied == wanted);
    }
}
