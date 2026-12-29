//! What a build leaves behind when the package replaces it with another: a note
//! of what it can read, and its own files. Both are hidden, because the service
//! script deletes everything else in the folder before it starts the new build.
//! They last until that build has served, or has given its place back.

use std::path::Path;

use anyhow::Result;
use serde::{Deserialize, Serialize};

use super::Target;
use crate::services::settings::build_info;
use crate::state::SharedState;

mod aside;
mod first_start;
mod keep;

pub use aside::step_aside;
pub use first_start::OnTrial;

const NOTE: &str = ".on-trial.json";
const KEPT: &str = ".previous";
const WORD: &str = ".gave-back.json";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Trial {
    /// The build taking over, on trial until it has served.
    pub build: u64,
    /// The build it replaces.
    pub previous: u64,
    /// The newest core schema the replaced build knows.
    pub schema: u32,
    /// The version the core database is at when it stops.
    pub database: u32,
    /// How many times the build taking over has started.
    #[serde(default)]
    pub starts: u32,
    /// Why the last start failed, when it could say.
    #[serde(default)]
    pub reason: Option<String>,
}

/// What a build that could not start says to the one it gave its place back to.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Word {
    build: u64,
    reason: Option<String>,
}

/// Leaves the note and keeps the running files, when they are one of the builds
/// in `dir`: nothing deletes the build the package itself installed. An update
/// goes on without a way back rather than not at all, so a failure is only logged.
pub(super) fn hand_over(state: &SharedState, dir: &Path, to: &Target) {
    let running = std::env::current_exe().ok();
    let payload = running
        .as_deref()
        .and_then(|server| payload_in(dir, server));
    let left = keep::keep(payload, &dir.join(KEPT))
        .map_err(Into::into)
        .and_then(|()| leave_note(state, dir, to));
    if let Err(error) = left {
        tracing::warn!("the build this update replaces was not kept: {error:#}");
        forget(dir);
    }
}

fn leave_note(state: &SharedState, dir: &Path, to: &Target) -> Result<()> {
    let note = Trial {
        build: to.build,
        previous: build_info().number,
        schema: kroma_db::schema_version(),
        database: kroma_db::version_held(&state.db)?,
        starts: 0,
        reason: None,
    };
    write(&dir.join(NOTE), &note)
}

/// Removes the note and the files kept for it.
pub(super) fn forget(dir: &Path) {
    let _ = std::fs::remove_file(dir.join(NOTE));
    let _ = std::fs::remove_dir_all(dir.join(KEPT));
}

/// What to tell the owner when `target` gave its place back to this build. Said
/// once.
pub(super) fn word_of(dir: &Path, target: &Target) -> Option<String> {
    let path = dir.join(WORD);
    let word = read::<Word>(&path).filter(|word| word.build == target.build);
    let _ = std::fs::remove_file(path);
    let reason = word?.reason.unwrap_or_else(|| "it stopped before it could serve".into());
    Some(format!(
        "{target} could not start, so this server went back to the build before it. Nothing was lost. The reason: {reason}"
    ))
}

fn payload_in<'a>(dir: &Path, server: &'a Path) -> Option<&'a Path> {
    let payload = server.parent()?.parent()?;
    (payload.parent()? == dir.canonicalize().ok()?).then_some(payload)
}

fn read<T: serde::de::DeserializeOwned>(path: &Path) -> Option<T> {
    serde_json::from_slice(&std::fs::read(path).ok()?).ok()
}

fn write(path: &Path, value: &impl Serialize) -> Result<()> {
    let part = path.with_extension("part");
    std::fs::write(&part, serde_json::to_vec(value)?)?;
    std::fs::rename(&part, path)?;
    Ok(())
}

#[cfg(test)]
mod tests;
