//! Leaving the core database to a build from before the one that upgraded it.

use std::path::Path;

use anyhow::{Result, ensure};

use super::steps;

/// Leaves the core database at `path` as a build that knows its schema up to
/// `known`, and that last had it at `held`, can open it: as it is while that build
/// still reads it, and back to the copy made at `held` otherwise. Fails, with
/// nothing changed, when there is no such copy.
pub fn go_back(path: &Path, known: u32, held: u32) -> Result<()> {
    let now = kroma_sqlite::version_of(path)?.unwrap_or(held);
    if now <= known || steps::READABLE_FROM <= known {
        return Ok(());
    }
    let copy = kroma_sqlite::earlier_copy(path, known).filter(|copy| copy.version == held);
    ensure!(
        copy.is_some(),
        "no copy of the database at version {held} was kept"
    );
    kroma_sqlite::rewind(path, held).map(drop)
}

#[cfg(test)]
mod tests;
