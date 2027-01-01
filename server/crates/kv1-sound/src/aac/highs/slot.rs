use std::array::from_fn;

/// How many bands the sound is set apart into.
pub(super) const BANDS: usize = 64;
/// How many slots a frame has, each of as many samples as there are bands.
pub(super) const SLOTS: usize = 32;

/// How strong each band is.
pub(super) type PerBand = [f32; BANDS];

/// What is heard in one slot: for each band, a point that turns with its sound.
pub(super) type Slot = Points<BANDS>;

/// The same for any set of places.
#[derive(Clone)]
pub(super) struct Points<const N: usize> {
    pub(super) re: [f32; N],
    pub(super) im: [f32; N],
}

impl<const N: usize> Points<N> {
    pub(super) const SILENT: Self = Self {
        re: [0.0; N],
        im: [0.0; N],
    };

    /// As many of them as there are to be, from one place on.
    pub(super) fn some<const M: usize>(&self, from: usize) -> Points<M> {
        Points {
            re: from_fn(|at| self.re[from + at]),
            im: from_fn(|at| self.im[from + at]),
        }
    }

    /// Puts others in place of its own, from one place on.
    pub(super) fn put<const M: usize>(&mut self, from: usize, others: &Points<M>) {
        self.re[from..][..M].copy_from_slice(&others.re);
        self.im[from..][..M].copy_from_slice(&others.im);
    }

    /// Each turned as far as the one of `by`.
    pub(super) fn turned(&self, by: &Self) -> Self {
        Self {
            re: from_fn(|at| self.re[at] * by.re[at] - self.im[at] * by.im[at]),
            im: from_fn(|at| self.re[at] * by.im[at] + self.im[at] * by.re[at]),
        }
    }

    /// Each so many times as loud.
    pub(super) fn times(&self, loud: &[f32; N]) -> Self {
        Self {
            re: from_fn(|at| loud[at] * self.re[at]),
            im: from_fn(|at| loud[at] * self.im[at]),
        }
    }

    /// Each with the one of `others`, so many times as loud.
    pub(super) fn with(&self, others: &Self, loud: &[f32; N]) -> Self {
        Self {
            re: from_fn(|at| self.re[at] + loud[at] * others.re[at]),
            im: from_fn(|at| self.im[at] + loud[at] * others.im[at]),
        }
    }
}
