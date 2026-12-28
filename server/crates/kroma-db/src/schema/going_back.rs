//! Leaving the core database to a build from before the one that upgraded it.

use std::path::Path;

use anyhow::{Result, ensure};

use super::{init, schema_version, steps};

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

/// Makes the core database at `path` one this build opens, after a later build that
/// is given up upgraded it: as it is while this build still reads it, and back to
/// the newest copy it reads otherwise. Answers the version it went back to, if it
/// did. Fails, with nothing changed, when there is no such copy.
pub fn come_back(path: &Path) -> Result<Option<u32>> {
    let known = schema_version();
    let held = kroma_sqlite::version_of(path)?;
    if held.is_none_or(|version| version <= known) || init(path).is_ok() {
        return Ok(None);
    }
    let back = kroma_sqlite::rewind(path, known)?;
    ensure!(
        back.is_some(),
        "no copy of the database this KROMA reads was kept"
    );
    Ok(back)
}

#[cfg(test)]
mod tests;
