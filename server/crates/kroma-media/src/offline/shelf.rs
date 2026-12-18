use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use kroma_primitives::short_hash;

use super::recipe::Recipe;

const VERSION: &str = "1";
const FINISHED: &str = "mp4";
const WORK: &str = "work";
const IN_USE: Duration = Duration::from_secs(6 * 3600);
const IDLE_LIMIT: Duration = Duration::from_secs(3 * 24 * 3600);

pub(super) struct Kept {
    pub path: PathBuf,
    pub bytes: u64,
    pub idle: Duration,
}

pub(super) fn key(recipe: &Recipe) -> Option<String> {
    let meta = fs::metadata(&recipe.input).ok()?;
    let modified = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
    let source = format!(
        "{}|{}|{}",
        recipe.input.display(),
        meta.len(),
        modified.as_nanos()
    );
    Some(short_hash(&format!(
        "{VERSION}|{source}|{}",
        recipe.token()
    )))
}

pub(super) fn finished(root: &Path, key: &str) -> PathBuf {
    root.join(format!("{key}.{FINISHED}"))
}

pub(super) fn work(root: &Path, key: &str) -> PathBuf {
    root.join(format!("{key}.{WORK}"))
}

pub(super) fn written(root: &Path, key: &str, pass: u64) -> PathBuf {
    work(root, key).join(format!("{pass}.{FINISHED}"))
}

pub(super) fn kept(root: &Path, used: &HashMap<String, Instant>) -> Vec<Kept> {
    let Ok(entries) = fs::read_dir(root) else {
        return Vec::new();
    };
    entries
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|ext| ext == FINISHED))
        .filter_map(|path| {
            let meta = fs::metadata(&path).ok()?;
            let idle = idle(&path, &meta, used);
            Some(Kept {
                path,
                bytes: meta.len(),
                idle,
            })
        })
        .collect()
}

pub(super) fn doomed(mut kept: Vec<Kept>, room: u64, budget: u64) -> Vec<PathBuf> {
    kept.sort_by_key(|k| std::cmp::Reverse(k.idle));
    let mut total: u64 = kept.iter().map(|k| k.bytes).sum();
    let mut out = Vec::new();
    for k in kept {
        let crowded = budget > 0 && total.saturating_add(room) > budget;
        if k.idle > IDLE_LIMIT || (crowded && k.idle > IN_USE) {
            total = total.saturating_sub(k.bytes);
            out.push(k.path);
        }
    }
    out
}

pub(super) fn clear_work(root: &Path) {
    let Ok(entries) = fs::read_dir(root) else {
        return;
    };
    for path in entries.filter_map(Result::ok).map(|entry| entry.path()) {
        if path.extension().is_some_and(|ext| ext == WORK) {
            let _ = fs::remove_dir_all(&path);
        }
    }
}

fn idle(path: &Path, meta: &fs::Metadata, used: &HashMap<String, Instant>) -> Duration {
    let stem = path
        .file_stem()
        .and_then(std::ffi::OsStr::to_str)
        .unwrap_or_default();
    match used.get(stem) {
        Some(at) => at.elapsed(),
        None => meta
            .modified()
            .ok()
            .and_then(|at| SystemTime::now().duration_since(at).ok())
            .unwrap_or_default(),
    }
}
