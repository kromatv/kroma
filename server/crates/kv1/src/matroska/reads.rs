use std::fs::File;
use std::io;
#[cfg(target_os = "linux")]
use std::num::NonZero;
use std::os::unix::fs::FileExt;

#[cfg(target_os = "linux")]
use rustix::fs::{Advice, fadvise};

use crate::bytes::read_into;

/// A disk turns past what lies between two places nearer than this sooner than it
/// moves to the second.
pub(super) const NEAR: u64 = 256 << 10;
const LARGEST: usize = 32 << 20;

pub(super) struct Reads {
    pub(super) file: File,
    pub(super) len: u64,
}

impl Reads {
    /// `len` bytes from `at`, or fewer where the file ends.
    pub(super) fn some(&self, at: u64, len: u64) -> io::Result<Vec<u8>> {
        let mut bytes = Vec::new();
        self.over(&mut bytes, (at, len))?;
        Ok(bytes)
    }

    /// Puts them in the place of what `held` has.
    pub(super) fn over(&self, held: &mut Vec<u8>, (at, len): (u64, u64)) -> io::Result<()> {
        let len = len.min(self.len.saturating_sub(at));
        held.clear();
        read_into(held, &self.file, (at, 0..usize::try_from(len).unwrap_or(0)))
    }

    /// Has the system read what comes from `at` on while something else is done, and
    /// says up to where.
    pub(super) fn ahead(&self, at: u64) -> u64 {
        const MOST_PER_CALL: u64 = 128 << 10;
        const CALLS: u64 = 8;
        #[cfg(target_os = "linux")]
        for nth in 0..CALLS {
            let _ = fadvise(
                &self.file,
                at + nth * MOST_PER_CALL,
                NonZero::new(MOST_PER_CALL),
                Advice::WillNeed,
            );
        }
        at + CALLS * MOST_PER_CALL
    }

    pub(super) fn exactly(&self, at: u64, len: usize) -> io::Result<Vec<u8>> {
        if len > LARGEST {
            return Err(io::Error::other("a subtitle too large to be one"));
        }
        let mut bytes = vec![0; len];
        self.file.read_exact_at(&mut bytes, at)?;
        Ok(bytes)
    }
}
