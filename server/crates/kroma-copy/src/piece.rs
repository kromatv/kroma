use core::arch::x86_64::{__m128i, _mm_loadu_si128, _mm_storeu_si128};

pub type Block = Two<Two<__m128i>>;

pub const WORD: usize = size_of::<u64>();
pub const BLOCK: usize = size_of::<Block>();
/// From here on a string instruction, slow to start, is ahead of the blocks.
pub const LARGE: usize = 1536;

/// Bytes that travel in registers, from and to an address of any alignment.
pub trait Piece: Copy {
    /// # Safety
    /// `from` is readable for the size of the piece.
    unsafe fn read(from: *const u8) -> Self;

    /// # Safety
    /// `to` is writable for the size of the piece.
    unsafe fn write(self, to: *mut u8);
}

macro_rules! number {
    ($($number:ty),*) => {$(
        impl Piece for $number {
            #[inline(always)]
            unsafe fn read(from: *const u8) -> Self {
                // SAFETY: the caller's promise.
                unsafe { from.cast::<Self>().read_unaligned() }
            }

            #[inline(always)]
            unsafe fn write(self, to: *mut u8) {
                // SAFETY: the caller's promise.
                unsafe { to.cast::<Self>().write_unaligned(self) }
            }
        }
    )*};
}

number!(u16, u32, u64);

impl Piece for __m128i {
    #[inline(always)]
    unsafe fn read(from: *const u8) -> Self {
        // SAFETY: the caller's promise.
        unsafe { _mm_loadu_si128(from.cast()) }
    }

    #[inline(always)]
    unsafe fn write(self, to: *mut u8) {
        // SAFETY: the caller's promise.
        unsafe { _mm_storeu_si128(to.cast(), self) }
    }
}

/// Two pieces, one after the other.
#[derive(Clone, Copy)]
pub struct Two<P>(pub P, pub P);

impl<P: Piece> Piece for Two<P> {
    #[inline(always)]
    unsafe fn read(from: *const u8) -> Self {
        // SAFETY: the caller vouches for both halves.
        unsafe { Self(P::read(from), P::read(from.add(size_of::<P>()))) }
    }

    #[inline(always)]
    unsafe fn write(self, to: *mut u8) {
        // SAFETY: the caller vouches for both halves.
        unsafe {
            self.0.write(to);
            self.1.write(to.add(size_of::<P>()));
        }
    }
}
