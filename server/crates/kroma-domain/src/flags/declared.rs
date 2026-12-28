//! Written by `bun run flags`, never by hand.

use super::Stage;

/// A feature an owner can turn on and off.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Flag {
    WatchTogether,
}

impl Flag {
    pub const ALL: &'static [Flag] = &[
        Flag::WatchTogether,
    ];

    pub(super) fn declared(self) -> (&'static str, Stage) {
        match self {
            Flag::WatchTogether => ("watchTogether", Stage::Released),
        }
    }
}
