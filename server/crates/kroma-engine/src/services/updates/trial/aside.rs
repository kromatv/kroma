//! The files of a build an update replaced, out of the service script's way. The
//! script deletes that build before it starts the new one: thousands of files, on
//! a disk that may be busy, while nothing answers. It leaves a hidden folder
//! alone, and the new build deletes that one once it serves.

use std::path::Path;

use super::{payload_in, read, Trial, NOTE};
use crate::config::Config;
use crate::infra::or_warn::OrWarn;
use crate::services::settings::build_info;

const REPLACED: &str = ".replaced-";

/// Hides the files of the running build, when an update left in the folder of
/// `config` the one that takes over. The last thing a server does: it has none of
/// its files after.
pub fn step_aside(config: &Config) {
    let server = std::env::current_exe().ok();
    let Some((server, dir)) = server.zip(config.self_update_dir.as_deref()) else { return };
    hide(&server, dir);
}

pub(super) fn hide(server: &Path, dir: &Path) {
    let Some(payload) = payload_in(dir, server).filter(|_| is_replaced(dir)) else { return };
    let hidden = dir.join(format!("{REPLACED}{}", build_info().number));
    std::fs::rename(payload, hidden).or_warn("the build this update replaces was not hidden");
}

fn is_replaced(dir: &Path) -> bool {
    let note = read::<Trial>(&dir.join(NOTE));
    note.is_some_and(|note| {
        note.previous == build_info().number && dir.join(note.build.to_string()).is_dir()
    })
}

/// Deletes the builds that were hidden in `dir`.
pub(super) fn sweep(dir: &Path) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        if entry.file_name().to_string_lossy().starts_with(REPLACED) {
            let _ = std::fs::remove_dir_all(entry.path());
        }
    }
}
