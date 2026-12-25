use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

use kroma_primitives::{file_stamp, short_hash};

use super::recipe::Recipe;

const VERSION: &str = "1";
const FINISHED: &str = "mp4";
const WORK: &str = "work";
const PICTURE: &str = "picture";
const PIECES: &str = "pieces";
const REFUSED: &str = "refused";
const IN_USE: Duration = Duration::from_secs(6 * 3600);
const DAY: Duration = Duration::from_secs(24 * 3600);
const IDLE_LIMITS: [(&str, Duration); 4] = [
    (FINISHED, DAY.saturating_mul(3)),
    (PICTURE, DAY.saturating_mul(14)),
    (PIECES, DAY.saturating_mul(14)),
    (REFUSED, DAY),
];

pub(super) struct Kept {
    pub path: PathBuf,
    pub bytes: u64,
    pub idle: Duration,
    /// How long it may stay with nobody asking for it.
    pub limit: Duration,
}

/// Where a title's small picture is kept, and what is left of making it.
pub(super) struct Place {
    pub picture: PathBuf,
    pub pieces: PathBuf,
    refused: PathBuf,
}

impl Place {
    /// `None` where the title's file cannot be read.
    pub(super) fn of(root: &Path, input: &Path) -> Option<Self> {
        let key = short_hash(&format!("{VERSION}|{}", file_stamp(input)?));
        Some(Self {
            picture: root.join(format!("{key}.{PICTURE}")),
            pieces: root.join(format!("{key}.{PIECES}")),
            refused: root.join(format!("{key}.{REFUSED}")),
        })
    }

    pub(super) fn refuse(&self) {
        let _ = fs::write(&self.refused, []);
    }

    pub(super) fn is_refused(&self) -> bool {
        fs::metadata(&self.refused).is_ok_and(|meta| age(&meta) < DAY)
    }
}

pub(super) fn key(recipe: &Recipe) -> Option<String> {
    let source = file_stamp(&recipe.input)?;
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

/// Where what leaves the shelf for `key` waits to be deleted.
pub(super) fn leaving(root: &Path, key: &str) -> PathBuf {
    root.join(format!("{key}-leaving.{WORK}"))
}

/// Marks `path` as asked for now. Whether it is there.
pub(super) fn touch(path: &Path) -> bool {
    let now = SystemTime::now();
    fs::File::open(path).is_ok_and(|file| {
        let _ = file.set_modified(now);
        true
    })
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
        .filter_map(|path| {
            let limit = idle_limit(&path)?;
            let meta = fs::metadata(&path).ok()?;
            let idle = idle(&path, &meta, used);
            Some(Kept {
                bytes: weight(&path, &meta),
                path,
                idle,
                limit,
            })
        })
        .collect()
}

fn idle_limit(path: &Path) -> Option<Duration> {
    let kind = path.extension()?;
    let known = IDLE_LIMITS.iter().find(|(ext, _)| kind == *ext);
    known.map(|(_, limit)| *limit)
}

fn weight(path: &Path, meta: &fs::Metadata) -> u64 {
    if meta.is_file() {
        return meta.len();
    }
    let files = fs::read_dir(path).into_iter().flatten().flatten();
    files
        .filter_map(|file| Some(file.metadata().ok()?.len()))
        .sum()
}

/// The most `budget` lets the shelf hold, 0 being no limit.
pub(super) fn cap(budget: u64) -> u64 {
    match budget {
        0 => u64::MAX,
        budget => budget,
    }
}

pub(super) fn doomed(mut kept: Vec<Kept>, room: u64, budget: u64) -> Vec<PathBuf> {
    kept.sort_by_key(|k| std::cmp::Reverse(k.idle));
    let mut total: u64 = kept.iter().map(|k| k.bytes).sum();
    let mut out = Vec::new();
    for k in kept {
        let crowded = total.saturating_add(room) > cap(budget);
        if k.idle > k.limit || (crowded && k.idle > IN_USE) {
            total = total.saturating_sub(k.bytes);
            out.push(k.path);
        }
    }
    out
}

/// Moves `paths` into the folder `aside`, off the shelf at once: a film of many
/// gigabytes takes a slow disk seconds to delete, and no time to rename.
pub(super) fn set_aside(paths: Vec<PathBuf>, aside: &Path) {
    if paths.is_empty() || fs::create_dir_all(aside).is_err() {
        return;
    }
    for path in paths {
        if let Some(name) = path.file_name() {
            let _ = fs::rename(&path, aside.join(name));
        }
    }
}

pub(super) fn remove(path: &Path) {
    let _ = match path.is_dir() {
        true => fs::remove_dir_all(path),
        false => fs::remove_file(path),
    };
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
        None => age(meta),
    }
}

fn age(meta: &fs::Metadata) -> Duration {
    meta.modified()
        .ok()
        .and_then(|at| SystemTime::now().duration_since(at).ok())
        .unwrap_or_default()
}
