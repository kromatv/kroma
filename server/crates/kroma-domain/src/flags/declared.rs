//! Written by `bun run flags`, never by hand.

use super::Stage;

/// A feature an owner can turn on and off.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Flag {
    Kv1,
    WatchTogether,
}

impl Flag {
    pub const ALL: &[Flag] = &[
        Flag::Kv1,
        Flag::WatchTogether,
    ];

    pub(super) fn declared(self) -> (&'static str, Stage) {
        match self {
            Flag::Kv1 => ("kv1", Stage::Beta),
            Flag::WatchTogether => ("watchTogether", Stage::Released),
        }
    }
}
