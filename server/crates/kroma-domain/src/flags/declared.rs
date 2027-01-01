//! Written by `bun run flags`, never by hand.

use super::Stage;

/// A feature an owner can turn on and off.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Flag {
    Kv1,
    LightDownloads,
    NewLayouts,
    NewTitlePages,
    NewTv,
    OnScreen,
    ParallelDownloads,
    PreviewClips,
    WatchTogether,
}

impl Flag {
    pub const ALL: &[Flag] = &[
        Flag::Kv1,
        Flag::LightDownloads,
        Flag::NewLayouts,
        Flag::NewTitlePages,
        Flag::NewTv,
        Flag::OnScreen,
        Flag::ParallelDownloads,
        Flag::PreviewClips,
        Flag::WatchTogether,
    ];

    const DECLARED: [(&str, Stage); Self::ALL.len()] = [
        ("kv1", Stage::Beta),
        ("lightDownloads", Stage::Beta),
        ("newLayouts", Stage::Beta),
        ("newTitlePages", Stage::Beta),
        ("newTv", Stage::Beta),
        ("onScreen", Stage::Beta),
        ("parallelDownloads", Stage::Beta),
        ("previewClips", Stage::Beta),
        ("watchTogether", Stage::Released),
    ];

    pub(super) fn declared(self) -> (&'static str, Stage) {
        Self::DECLARED[self as usize]
    }
}
