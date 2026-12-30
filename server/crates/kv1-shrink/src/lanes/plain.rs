use std::array::from_fn;

/// Eight numbers of sixteen bits.
#[derive(Clone, Copy)]
pub(crate) struct Eight([i16; 8]);

/// Four numbers of thirty-two bits.
#[derive(Clone, Copy)]
pub(crate) struct Four([i32; 4]);

fn held(number: i32) -> i16 {
    number.clamp(i32::from(i16::MIN), i32::from(i16::MAX)) as i16
}

// Which numbers of two are taken in turn, those of the second from 8 on.
const ONE_BY_ONE: [[usize; 8]; 2] = [[0, 8, 1, 9, 2, 10, 3, 11], [4, 12, 5, 13, 6, 14, 7, 15]];
const TWO_BY_TWO: [[usize; 8]; 2] = [[0, 1, 8, 9, 2, 3, 10, 11], [4, 5, 12, 13, 6, 7, 14, 15]];
const FOUR_BY_FOUR: [[usize; 8]; 2] = [[0, 1, 2, 3, 8, 9, 10, 11], [4, 5, 6, 7, 12, 13, 14, 15]];

impl Eight {
    #[inline(always)]
    pub(crate) fn all(number: i16) -> Self {
        Self([number; 8])
    }

    #[inline(always)]
    pub(crate) fn of(each: &[i16; 8]) -> Self {
        Self(*each)
    }

    /// `four` before four that are nothing.
    #[inline(always)]
    pub(crate) fn of_four(four: &[i16; 4]) -> Self {
        Self(from_fn(|at| four.get(at).copied().unwrap_or_default()))
    }

    #[inline(always)]
    pub(crate) fn each(self) -> [i16; 8] {
        self.0
    }

    #[inline(always)]
    fn with(self, other: Self, step: impl Fn(i16, i16) -> i16) -> Self {
        Self(from_fn(|at| step(self.0[at], other.0[at])))
    }

    #[inline(always)]
    pub(crate) fn plus(self, other: Self) -> Self {
        self.with(other, i16::wrapping_add)
    }

    #[inline(always)]
    pub(crate) fn minus(self, other: Self) -> Self {
        self.with(other, i16::wrapping_sub)
    }

    /// The sum, or the farthest there is where it would be too far.
    #[inline(always)]
    pub(crate) fn plus_held(self, other: Self) -> Self {
        self.with(other, i16::saturating_add)
    }

    #[inline(always)]
    pub(crate) fn or(self, other: Self) -> Self {
        self.with(other, |one, other| one | other)
    }

    /// The low half of each times `by`.
    #[inline(always)]
    pub(crate) fn times(self, by: Self) -> Self {
        self.with(by, i16::wrapping_mul)
    }

    /// The high half of each times `by`, where none of either is under nothing.
    #[inline(always)]
    pub(crate) fn times_high(self, by: Self) -> Self {
        self.with(by, |one, by| {
            ((u32::from(one as u16) * u32::from(by as u16)) >> 16) as i16
        })
    }

    #[inline(always)]
    pub(crate) fn size(self) -> Self {
        Self(self.0.map(i16::wrapping_abs))
    }

    /// Each under nothing where that of `other` is.
    #[inline(always)]
    pub(crate) fn on_side_of(self, other: Self) -> Self {
        self.with(
            other,
            |one, other| if other < 0 { one.wrapping_neg() } else { one },
        )
    }

    #[inline(always)]
    pub(crate) fn halved(self) -> Self {
        Self(self.0.map(|one| one >> 1))
    }

    /// Each without its lowest `bits`.
    #[inline(always)]
    pub(crate) fn lowered(self, bits: i32) -> Self {
        Self(self.0.map(|one| one >> bits))
    }

    /// Each with `bits` more under it.
    #[inline(always)]
    pub(crate) fn raised(self, bits: i32) -> Self {
        Self(self.0.map(|one| one << bits))
    }

    /// Every bit of each that is over that of `other`, and nothing elsewhere.
    #[inline(always)]
    pub(crate) fn over(self, other: Self) -> Self {
        self.with(other, |one, other| -i16::from(one > other))
    }

    /// Those that `are_there`, every bit of which is set, and nothing elsewhere.
    #[inline(always)]
    pub(crate) fn only(self, are_there: Self) -> Self {
        self.with(are_there, |one, is_there| one & is_there)
    }

    /// Itself with those of `other` that `are_there` in their places.
    #[inline(always)]
    pub(crate) fn replaced(self, other: Self, are_there: Self) -> Self {
        let left = self.with(are_there, |one, is_there| one & !is_there);
        left.or(other.only(are_there))
    }

    /// The first of each half in all of that half, and the last of each.
    #[inline(always)]
    pub(crate) fn outer(self) -> [Self; 2] {
        [0, 3].map(|nth| Self(from_fn(|at| self.0[at / 4 * 4 + nth])))
    }

    /// Those of `other` where these are `wanted`, and nothing elsewhere.
    #[inline(always)]
    pub(crate) fn where_is(self, wanted: Self, other: Self) -> Self {
        let is_wanted = self.with(wanted, |one, wanted| i16::from(one == wanted));
        is_wanted.with(other, |is_wanted, other| is_wanted * other)
    }

    /// Each without its lowest `bits`, taken as more than nothing.
    #[inline(always)]
    pub(crate) fn without(self, bits: i32) -> Self {
        Self(self.0.map(|one| (one as u16 >> bits) as i16))
    }

    #[inline(always)]
    pub(crate) fn most(self, other: Self) -> Self {
        self.with(other, i16::max)
    }

    #[inline(always)]
    pub(crate) fn least(self, other: Self) -> Self {
        self.with(other, i16::min)
    }

    /// The last of them first.
    #[inline(always)]
    pub(crate) fn turned_round(self) -> Self {
        Self(from_fn(|at| self.0[7 - at]))
    }

    #[inline(always)]
    pub(crate) fn is_nothing(self) -> bool {
        self.0 == [0; 8]
    }

    #[inline(always)]
    fn chosen(self, other: Self, from: [usize; 8]) -> Self {
        Self(from.map(|at| if at < 8 { self.0[at] } else { other.0[at - 8] }))
    }

    #[inline(always)]
    fn chosen_twice(self, other: Self, from: [[usize; 8]; 2]) -> [Self; 2] {
        from.map(|from| self.chosen(other, from))
    }

    /// One of each in turn: of their first four, then of their last.
    #[inline(always)]
    pub(crate) fn woven(self, other: Self) -> [Self; 2] {
        self.chosen_twice(other, ONE_BY_ONE)
    }

    /// Two of each in turn.
    #[inline(always)]
    pub(crate) fn woven_pairs(self, other: Self) -> [Self; 2] {
        self.chosen_twice(other, TWO_BY_TWO)
    }

    /// The first halves of both, then the last.
    #[inline(always)]
    pub(crate) fn woven_halves(self, other: Self) -> [Self; 2] {
        self.chosen_twice(other, FOUR_BY_FOUR)
    }

    /// Which numbers are not nothing, a bit for each of these and then of `other`.
    #[inline(always)]
    pub(crate) fn told(self, other: Self) -> u32 {
        let all = self.0.iter().chain(&other.0).zip(0..);
        all.fold(0, |told, (one, at)| told | u32::from(*one != 0) << at)
    }

    /// The sum of each pair, each number times that of `by`.
    #[inline(always)]
    pub(crate) fn sums(self, by: Self) -> Four {
        let one = |at: usize| i32::from(self.0[at]) * i32::from(by.0[at]);
        Four(from_fn(|at| one(2 * at).wrapping_add(one(2 * at + 1))))
    }
}

impl Four {
    #[inline(always)]
    pub(crate) fn all(number: i32) -> Self {
        Self([number; 4])
    }

    #[inline(always)]
    pub(crate) fn plus(self, other: Self) -> Self {
        Self(from_fn(|at| self.0[at].wrapping_add(other.0[at])))
    }

    #[inline(always)]
    pub(crate) fn minus(self, other: Self) -> Self {
        Self(from_fn(|at| self.0[at].wrapping_sub(other.0[at])))
    }

    /// These and then those of `other` without their lowest `bits`, held within
    /// sixteen.
    #[inline(always)]
    pub(crate) fn without(self, other: Self, bits: i32) -> Eight {
        let all = [self.0, other.0];
        Eight(from_fn(|at| held(all[at / 4][at % 4] >> bits)))
    }
}
