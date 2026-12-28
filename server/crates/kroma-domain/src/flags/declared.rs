//! Written by `bun run flags`, never by hand.

use super::Stage;

/// A feature an owner can turn on and off.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Flag {
    NewLayouts,
    PreviewClips,
    WatchTogether,
}

impl Flag {
    pub const ALL: &[Flag] = &[
        Flag::NewLayouts,
        Flag::PreviewClips,
        Flag::WatchTogether,
    ];

    pub(super) fn declared(self) -> (&'static str, Stage) {
        match self {
            Flag::NewLayouts => ("newLayouts", Stage::Beta),
            Flag::PreviewClips => ("previewClips", Stage::Beta),
            Flag::WatchTogether => ("watchTogether", Stage::Released),
        }
    }
}
