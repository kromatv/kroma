use std::marker::PhantomData;

/// Rows of `WIDE` samples, of which it is made sure once that all are there.
pub(crate) struct Rows<'a, const WIDE: usize> {
    begins: Begins,
    of: PhantomData<&'a [i16]>,
}

/// The same, to be written.
pub(crate) struct RowsMut<'a, const WIDE: usize> {
    begins: Begins,
    of: PhantomData<&'a mut [i16]>,
}

/// Where the rows that are left begin.
struct Begins {
    next: *mut i16,
    stride: usize,
    left: usize,
}

/// Whether `count` rows of `wide` samples are all there from `at` on, `stride` apart,
/// and none is part of another.
#[inline(always)]
fn are_there(len: usize, (at, stride): (usize, usize), (wide, count): (usize, usize)) -> bool {
    let last = count
        .checked_sub(1)
        .and_then(|before| before.checked_mul(stride));
    let end = last.and_then(|last| last.checked_add(at)?.checked_add(wide));
    stride >= wide && end.is_some_and(|end| end <= len)
}

impl Begins {
    /// Those of so many rows of so many samples, or of none where one is not there.
    #[inline(always)]
    fn new(
        (all, len): (*mut i16, usize),
        (at, stride): (usize, usize),
        (wide, count): (usize, usize),
    ) -> Self {
        let is_there = are_there(len, (at, stride), (wide, count));
        Self {
            next: all.wrapping_add(at),
            stride,
            left: if is_there { count } else { 0 },
        }
    }
}

impl Iterator for Begins {
    type Item = *mut i16;

    #[inline(always)]
    fn next(&mut self) -> Option<Self::Item> {
        self.left = self.left.checked_sub(1)?;
        let row = self.next;
        self.next = row.wrapping_add(self.stride);
        Some(row)
    }
}

impl<'a, const WIDE: usize> Rows<'a, WIDE> {
    /// `count` rows of `all`, the first at `at` and each `stride` after the one before.
    /// None where one is not there.
    #[inline(always)]
    pub(crate) fn new(all: &'a [i16], place: (usize, usize), count: usize) -> Self {
        let whole = (all.as_ptr().cast_mut(), all.len());
        Self {
            begins: Begins::new(whole, place, (WIDE, count)),
            of: PhantomData,
        }
    }
}

impl<'a, const WIDE: usize> RowsMut<'a, WIDE> {
    /// As [`Rows::new`].
    #[inline(always)]
    pub(crate) fn new(all: &'a mut [i16], place: (usize, usize), count: usize) -> Self {
        let len = all.len();
        Self {
            begins: Begins::new((all.as_mut_ptr(), len), place, (WIDE, count)),
            of: PhantomData,
        }
    }
}

impl<'a, const WIDE: usize> Iterator for Rows<'a, WIDE> {
    type Item = &'a [i16; WIDE];

    #[inline(always)]
    fn next(&mut self) -> Option<Self::Item> {
        // Each lies in what was borrowed.
        self.begins.next().map(|row| unsafe { &*row.cast() })
    }
}

impl<'a, const WIDE: usize> Iterator for RowsMut<'a, WIDE> {
    type Item = &'a mut [i16; WIDE];

    #[inline(always)]
    fn next(&mut self) -> Option<Self::Item> {
        // Each lies in what was borrowed, and none is part of another.
        self.begins.next().map(|row| unsafe { &mut *row.cast() })
    }
}

/// Eight rows of `all`, as of [`Rows::new`].
#[inline(always)]
pub(crate) fn eight_rows<const WIDE: usize>(
    all: &[i16],
    (at, stride): (usize, usize),
) -> Option<[&[i16; WIDE]; 8]> {
    are_there(all.len(), (at, stride), (WIDE, 8)).then(|| {
        // Each lies in what was borrowed.
        std::array::from_fn(|row| unsafe { &*all.as_ptr().add(at + row * stride).cast() })
    })
}

/// The same, to be written.
#[inline(always)]
pub(crate) fn eight_rows_mut<const WIDE: usize>(
    all: &mut [i16],
    (at, stride): (usize, usize),
) -> Option<[&mut [i16; WIDE]; 8]> {
    let is_there = are_there(all.len(), (at, stride), (WIDE, 8));
    let first = all.as_mut_ptr();
    is_there.then(|| {
        // Each lies in what was borrowed, and none is part of another.
        std::array::from_fn(|row| unsafe { &mut *first.add(at + row * stride).cast() })
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rows_are_as_far_apart_as_told() {
        let mut all: Vec<i16> = (0..30).collect();

        let rows: Vec<_> = Rows::<3>::new(&all, (2, 10), 3).copied().collect();
        assert_eq!(rows, [[2, 3, 4], [12, 13, 14], [22, 23, 24]]);

        RowsMut::<3>::new(&mut all, (7, 10), 3).for_each(|row| *row = [0; 3]);
        let left: Vec<i16> = all.into_iter().filter(|sample| *sample != 0).collect();
        assert_eq!(left.len(), 20);
        assert!([7, 8, 9, 17, 29].iter().all(|gone| !left.contains(gone)));
    }

    #[test]
    fn eight_rows_are_read_and_written() {
        let mut all: Vec<i16> = (0..80).collect();

        let last = eight_rows::<2>(&all, (8, 10)).map(|rows| *rows[7]);
        assert_eq!(last, Some([78, 79]));

        let rows = eight_rows_mut::<2>(&mut all, (0, 10));
        rows.into_iter().flatten().for_each(|row| row[1] = -1);
        assert_eq!(all.iter().filter(|sample| **sample == -1).count(), 8);
    }

    #[test]
    fn there_are_none_where_one_is_not_whole() {
        let mut all = [0; 80];

        for (place, count) in [
            ((8, 10), 8),
            ((0, 2), 4),
            ((0, usize::MAX), 3),
            ((0, 10), 0),
        ] {
            assert!(Rows::<3>::new(&all, place, count).next().is_none());
            assert!(RowsMut::<3>::new(&mut all, place, count).next().is_none());
        }
        assert!(eight_rows::<3>(&all, (8, 10)).is_none());
        assert!(eight_rows_mut::<3>(&mut all, (8, 10)).is_none());
    }
}
