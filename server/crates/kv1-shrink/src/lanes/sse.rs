#[allow(clippy::wildcard_imports)]
use std::arch::x86_64::*;

/// Eight numbers of sixteen bits.
#[derive(Clone, Copy)]
pub(crate) struct Eight(__m128i);

/// Four numbers of thirty-two bits.
#[derive(Clone, Copy)]
pub(crate) struct Four(__m128i);

// Every x86-64 has the instructions called here.
macro_rules! lanes {
    ($call:expr) => {
        unsafe { $call }
    };
}

// Numbers of two taken in turn: of their first halves, then of their last.
macro_rules! in_turn {
    ($one:ident, $other:ident, $first:ident, $last:ident) => {
        lanes!([
            Self($first($one.0, $other.0)),
            Self($last($one.0, $other.0))
        ])
    };
}

impl Eight {
    #[inline(always)]
    pub(crate) fn all(number: i16) -> Self {
        Self(lanes!(_mm_set1_epi16(number)))
    }

    #[inline(always)]
    pub(crate) fn of(each: &[i16; 8]) -> Self {
        Self(lanes!(_mm_loadu_si128(each.as_ptr().cast())))
    }

    /// `four` before four that are nothing.
    #[inline(always)]
    pub(crate) fn of_four(four: &[i16; 4]) -> Self {
        Self(lanes!(_mm_loadl_epi64(four.as_ptr().cast())))
    }

    #[inline(always)]
    pub(crate) fn each(self) -> [i16; 8] {
        let mut each = [0; 8];
        lanes!(_mm_storeu_si128(each.as_mut_ptr().cast(), self.0));
        each
    }

    #[inline(always)]
    pub(crate) fn plus(self, other: Self) -> Self {
        Self(lanes!(_mm_add_epi16(self.0, other.0)))
    }

    #[inline(always)]
    pub(crate) fn minus(self, other: Self) -> Self {
        Self(lanes!(_mm_sub_epi16(self.0, other.0)))
    }

    /// The sum, or the farthest there is where it would be too far.
    #[inline(always)]
    pub(crate) fn plus_held(self, other: Self) -> Self {
        Self(lanes!(_mm_adds_epi16(self.0, other.0)))
    }

    #[inline(always)]
    pub(crate) fn or(self, other: Self) -> Self {
        Self(lanes!(_mm_or_si128(self.0, other.0)))
    }

    /// The low half of each times `by`.
    #[inline(always)]
    pub(crate) fn times(self, by: Self) -> Self {
        Self(lanes!(_mm_mullo_epi16(self.0, by.0)))
    }

    /// The high half of each times `by`, where none of either is under nothing.
    #[inline(always)]
    pub(crate) fn times_high(self, by: Self) -> Self {
        Self(lanes!(_mm_mulhi_epu16(self.0, by.0)))
    }

    #[inline(always)]
    pub(crate) fn size(self) -> Self {
        Self(lanes!(_mm_max_epi16(
            self.0,
            _mm_sub_epi16(_mm_setzero_si128(), self.0)
        )))
    }

    /// Each under nothing where that of `other` is.
    #[inline(always)]
    pub(crate) fn on_side_of(self, other: Self) -> Self {
        let is_under = lanes!(_mm_srai_epi16::<15>(other.0));
        Self(lanes!(_mm_sub_epi16(
            _mm_xor_si128(self.0, is_under),
            is_under
        )))
    }

    #[inline(always)]
    pub(crate) fn halved(self) -> Self {
        Self(lanes!(_mm_srai_epi16::<1>(self.0)))
    }

    /// Each without its lowest `bits`.
    #[inline(always)]
    pub(crate) fn lowered(self, bits: i32) -> Self {
        Self(lanes!(_mm_sra_epi16(self.0, _mm_cvtsi32_si128(bits))))
    }

    /// Each with `bits` more under it.
    #[inline(always)]
    pub(crate) fn raised(self, bits: i32) -> Self {
        Self(lanes!(_mm_sll_epi16(self.0, _mm_cvtsi32_si128(bits))))
    }

    /// Every bit of each that is over that of `other`, and nothing elsewhere.
    #[inline(always)]
    pub(crate) fn over(self, other: Self) -> Self {
        Self(lanes!(_mm_cmpgt_epi16(self.0, other.0)))
    }

    /// Those that `are_there`, every bit of which is set, and nothing elsewhere.
    #[inline(always)]
    pub(crate) fn only(self, are_there: Self) -> Self {
        Self(lanes!(_mm_and_si128(self.0, are_there.0)))
    }

    /// Itself with those of `other` that `are_there` in their places.
    #[inline(always)]
    pub(crate) fn replaced(self, other: Self, are_there: Self) -> Self {
        Self(lanes!(_mm_or_si128(
            _mm_andnot_si128(are_there.0, self.0),
            _mm_and_si128(are_there.0, other.0)
        )))
    }

    /// The first of each half in all of that half, and the last of each.
    #[inline(always)]
    pub(crate) fn outer(self) -> [Self; 2] {
        const FIRST: i32 = 0b00_00_00_00;
        const LAST: i32 = 0b11_11_11_11;
        lanes!([
            Self(_mm_shufflehi_epi16::<FIRST>(_mm_shufflelo_epi16::<FIRST>(
                self.0
            ))),
            Self(_mm_shufflehi_epi16::<LAST>(_mm_shufflelo_epi16::<LAST>(
                self.0
            ))),
        ])
    }

    /// Those of `other` where these are `wanted`, and nothing elsewhere.
    #[inline(always)]
    pub(crate) fn where_is(self, wanted: Self, other: Self) -> Self {
        Self(lanes!(_mm_and_si128(
            _mm_cmpeq_epi16(self.0, wanted.0),
            other.0
        )))
    }

    /// Each without its lowest `bits`, taken as more than nothing.
    #[inline(always)]
    pub(crate) fn without(self, bits: i32) -> Self {
        Self(lanes!(_mm_srl_epi16(self.0, _mm_cvtsi32_si128(bits))))
    }

    #[inline(always)]
    pub(crate) fn most(self, other: Self) -> Self {
        Self(lanes!(_mm_max_epi16(self.0, other.0)))
    }

    #[inline(always)]
    pub(crate) fn least(self, other: Self) -> Self {
        Self(lanes!(_mm_min_epi16(self.0, other.0)))
    }

    /// The last of them first.
    #[inline(always)]
    pub(crate) fn turned_round(self) -> Self {
        const LAST_FIRST: i32 = 0b00_01_10_11;
        const HALVES: i32 = 0b01_00_11_10;
        Self(lanes!(_mm_shuffle_epi32::<HALVES>(_mm_shufflehi_epi16::<
            LAST_FIRST,
        >(
            _mm_shufflelo_epi16::<LAST_FIRST>(self.0)
        ))))
    }

    #[inline(always)]
    pub(crate) fn is_nothing(self) -> bool {
        lanes!(_mm_movemask_epi8(_mm_cmpeq_epi8(
            self.0,
            _mm_setzero_si128()
        ))) == 0xFFFF
    }

    /// One of each in turn: of their first four, then of their last.
    #[inline(always)]
    pub(crate) fn woven(self, other: Self) -> [Self; 2] {
        in_turn!(self, other, _mm_unpacklo_epi16, _mm_unpackhi_epi16)
    }

    /// Two of each in turn.
    #[inline(always)]
    pub(crate) fn woven_pairs(self, other: Self) -> [Self; 2] {
        in_turn!(self, other, _mm_unpacklo_epi32, _mm_unpackhi_epi32)
    }

    /// The first halves of both, then the last.
    #[inline(always)]
    pub(crate) fn woven_halves(self, other: Self) -> [Self; 2] {
        in_turn!(self, other, _mm_unpacklo_epi64, _mm_unpackhi_epi64)
    }

    /// Which numbers are not nothing, a bit for each of these and then of `other`.
    #[inline(always)]
    pub(crate) fn told(self, other: Self) -> u32 {
        let nothing = lanes!(_mm_cmpeq_epi8(
            _mm_packs_epi16(self.0, other.0),
            _mm_setzero_si128()
        ));
        !lanes!(_mm_movemask_epi8(nothing)) as u32 & 0xFFFF
    }

    /// The sum of each pair, each number times that of `by`.
    #[inline(always)]
    pub(crate) fn sums(self, by: Self) -> Four {
        Four(lanes!(_mm_madd_epi16(self.0, by.0)))
    }
}

impl Four {
    #[inline(always)]
    pub(crate) fn all(number: i32) -> Self {
        Self(lanes!(_mm_set1_epi32(number)))
    }

    #[inline(always)]
    pub(crate) fn plus(self, other: Self) -> Self {
        Self(lanes!(_mm_add_epi32(self.0, other.0)))
    }

    #[inline(always)]
    pub(crate) fn minus(self, other: Self) -> Self {
        Self(lanes!(_mm_sub_epi32(self.0, other.0)))
    }

    /// These and then those of `other` without their lowest `bits`, held within
    /// sixteen.
    #[inline(always)]
    pub(crate) fn without(self, other: Self, bits: i32) -> Eight {
        let by = lanes!(_mm_cvtsi32_si128(bits));
        let [first, last] = lanes!([_mm_sra_epi32(self.0, by), _mm_sra_epi32(other.0, by)]);
        Eight(lanes!(_mm_packs_epi32(first, last)))
    }
}
