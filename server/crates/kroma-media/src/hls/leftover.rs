//! What a server that was killed left behind. A remux at work notices nothing
//! until its folder is gone, and one that an older build paused never ends.

use std::fs;
use std::path::{absolute, Path};

use tracing::warn;

use super::process;
use super::session::Sessions;

impl Sessions {
    pub(super) fn end_leftovers(&self) {
        let root = self.root.clone();
        tokio::task::spawn_blocking(move || end_those_in(&root));
    }
}

fn end_those_in(root: &Path) {
    let Ok(root) = absolute(root) else { return };
    for pid in running().filter(|pid| is_adopted(*pid) && writes_in(&root, *pid)) {
        let ended = process::end(pid);
        warn!(pid, ended, "a remux was left by an earlier run");
    }
}

fn running() -> impl Iterator<Item = u32> {
    let entries = fs::read_dir("/proc").into_iter().flatten().flatten();
    entries.filter_map(|entry| entry.file_name().to_str()?.parse().ok())
}

fn is_adopted(pid: u32) -> bool {
    let stat = fs::read_to_string(format!("/proc/{pid}/stat")).unwrap_or_default();
    parent_of_ffmpeg(&stat).is_some_and(|parent| parent != std::process::id())
}

fn parent_of_ffmpeg(stat: &str) -> Option<u32> {
    let (_, state_and_parent) = stat.split_once(" (ffmpeg) ")?;
    state_and_parent.split(' ').nth(1)?.parse().ok()
}

fn writes_in(root: &Path, pid: u32) -> bool {
    let folder = fs::read_link(format!("/proc/{pid}/cwd")).unwrap_or_default();
    let command = fs::read(format!("/proc/{pid}/cmdline")).unwrap_or_default();
    let command = String::from_utf8_lossy(&command);
    progress_file(&command).is_some_and(|at| folder.join(at).starts_with(root))
}

fn progress_file(command: &str) -> Option<&str> {
    let mut args = command.split('\0');
    args.find(|arg| *arg == "-progress")?;
    args.next()
}

#[cfg(all(test, target_os = "linux"))]
mod tests;
