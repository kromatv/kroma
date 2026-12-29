use super::MOST;
use super::channel::{Coding, LONGEST};
use super::matrix::Matrix;
use super::restart::Restart;
use crate::bits::Bits;

const SHORTEST: usize = 8;

/// How the blocks of a layer are coded, until it says otherwise.
#[derive(Debug, PartialEq, Eq)]
pub(super) struct Params {
    /// How many samples a block lasts.
    pub(super) lasting: usize,
    pub(super) matrices: Vec<Matrix>,
    /// How many bits further up each channel is heard.
    pub(super) up: [u32; MOST],
    /// How many low bits each channel leaves out.
    pub(super) unused: [u32; MOST],
    pub(super) codings: [Coding; MOST],
    may_change: MayChange,
}

/// What a block may say anew.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct MayChange(u32);

impl MayChange {
    #[cfg(test)]
    pub(super) const ALL: Self = Self(0xFF);
    const ITSELF: u32 = 0;
    pub(super) const OFFSET: u32 = 1;
    pub(super) const FROM_ERRORS: u32 = 2;
    pub(super) const FROM_SOUND: u32 = 3;
    const UNUSED: u32 = 4;
    const UP: u32 = 5;
    const MATRICES: u32 = 6;
    const LASTING: u32 = 7;

    /// Whether a block says `what` anew here.
    pub(super) fn is_told(self, what: u32, bits: &mut Bits<'_>) -> bool {
        self.0 >> what & 1 == 1 && bits.flag()
    }
}

impl Params {
    /// What holds from a restart on.
    pub(super) fn new() -> Self {
        Self {
            lasting: SHORTEST,
            matrices: Vec::new(),
            up: [0; MOST],
            unused: [0; MOST],
            codings: [Coding::PLAIN; MOST],
            may_change: MayChange(0xFF),
        }
    }

    /// Reads what changes with a block, or `None` for what no coder writes.
    pub(super) fn change(&mut self, bits: &mut Bits<'_>, restart: &Restart) -> Option<()> {
        let mut may_change = self.may_change;
        if may_change.is_told(MayChange::ITSELF, bits) {
            may_change = MayChange(bits.take(8));
        }
        self.may_change = may_change;
        self.change_all(bits, restart)?;
        for coding in &mut self.codings[restart.coded.clone()] {
            if bits.flag() {
                coding.change(bits, may_change)?;
            }
        }
        Some(())
    }

    // What holds for more than one channel.
    fn change_all(&mut self, bits: &mut Bits<'_>, restart: &Restart) -> Option<()> {
        let may_change = self.may_change;
        if may_change.is_told(MayChange::LASTING, bits) {
            self.lasting = Some(bits.take(9) as usize)
                .filter(|lasting| (SHORTEST..=LONGEST).contains(lasting))?;
        }
        if may_change.is_told(MayChange::MATRICES, bits) {
            let count = bits.take(4);
            let matrices = (0..count).map(|_| Matrix::read(bits, restart));
            self.matrices = matrices.collect::<Option<_>>()?;
        }
        if may_change.is_told(MayChange::UP, bits) {
            for up in &mut self.up[..=restart.mixed] {
                *up = u32::try_from(bits.signed(4)).ok()?;
            }
        }
        if may_change.is_told(MayChange::UNUSED, bits) {
            self.unused[..=*restart.coded.end()].fill_with(|| bits.take(4));
        }
        Some(())
    }
}

#[cfg(test)]
mod tests;
