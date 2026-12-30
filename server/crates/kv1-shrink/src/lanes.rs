//! Eight numbers worked on at once, by the instructions every machine of a kind has.

#[cfg(any(test, not(target_arch = "x86_64")))]
mod plain;
#[cfg(target_arch = "x86_64")]
mod sse;

#[cfg(not(target_arch = "x86_64"))]
pub(crate) use plain::{Eight, Four};
#[cfg(target_arch = "x86_64")]
pub(crate) use sse::{Eight, Four};

impl Eight {
    /// The eight numbers of `all` from `at` on, or nothing where they are not there.
    #[inline(always)]
    pub(crate) fn at(all: &[i16], at: usize) -> Self {
        debug_assert!(at + 8 <= all.len());
        match all.get(at..at + 8).and_then(<[i16]>::first_chunk) {
            Some(eight) => Self::of(eight),
            None => Self::all(0),
        }
    }

    /// The four numbers of `all` from `at` on, before four that are nothing.
    #[inline(always)]
    pub(crate) fn four_at(all: &[i16], at: usize) -> Self {
        debug_assert!(at + 4 <= all.len());
        match all.get(at..at + 4).and_then(<[i16]>::first_chunk) {
            Some(four) => Self::of_four(four),
            None => Self::all(0),
        }
    }

    #[inline(always)]
    pub(crate) fn put(self, all: &mut [i16], at: usize) {
        debug_assert!(at + 8 <= all.len());
        if let Some(eight) = all.get_mut(at..at + 8).and_then(<[i16]>::first_chunk_mut) {
            *eight = self.each();
        }
    }

    /// Each side of a square of four turned into the other, of the first four numbers
    /// of each.
    #[inline(always)]
    pub(crate) fn turned_four(rows: [Self; 4]) -> [Self; 4] {
        let [a, b, c, d] = rows;
        let [first, last] = a.woven(b)[0].woven_pairs(c.woven(d)[0]);
        [
            first,
            first.woven_halves(first)[1],
            last,
            last.woven_halves(last)[1],
        ]
    }

    /// Each side of a square of eight turned into the other.
    #[inline(always)]
    pub(crate) fn turned(rows: [Self; 8]) -> [Self; 8] {
        let [a, b, c, d, e, f, g, h] = rows;
        let ([ab, ab_last], [cd, cd_last]) = (a.woven(b), c.woven(d));
        let ([ef, ef_last], [gh, gh_last]) = (e.woven(f), g.woven(h));
        let ([a0, a1], [a2, a3]) = (ab.woven_pairs(cd), ab_last.woven_pairs(cd_last));
        let ([e0, e1], [e2, e3]) = (ef.woven_pairs(gh), ef_last.woven_pairs(gh_last));
        let [r0, r1] = a0.woven_halves(e0);
        let [r2, r3] = a1.woven_halves(e1);
        let [r4, r5] = a2.woven_halves(e2);
        let [r6, r7] = a3.woven_halves(e3);
        [r0, r1, r2, r3, r4, r5, r6, r7]
    }

    /// Half of the sum of both, rounded up.
    #[inline(always)]
    pub(crate) fn middle(self, other: Self) -> Self {
        self.plus(other).plus(Self::all(1)).halved()
    }
}

#[cfg(all(test, target_arch = "x86_64"))]
mod tests;
