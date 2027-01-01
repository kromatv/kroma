use std::sync::LazyLock;

use crate::aac::books::Codes;
use crate::bits::Bits;

/// Codes that each stand for a change, as many of them for a fall as for a rise.
pub(super) struct Changes {
    codes: Codes,
    falls: i32,
}

/// The same, made when it is first read by.
pub(super) type Shared = LazyLock<Changes>;

impl Changes {
    pub(super) fn of(codes: &[(u8, u32)]) -> Self {
        Self {
            codes: Codes::of(codes),
            falls: codes.len() as i32 / 2,
        }
    }

    pub(super) fn next(&self, bits: &mut Bits<'_>) -> i32 {
        self.codes.next(bits) as i32 - self.falls
    }
}
