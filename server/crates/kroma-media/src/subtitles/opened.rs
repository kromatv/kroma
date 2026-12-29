use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::SystemTime;

use kv1::Captions;
use tracing::debug;

const HELD: usize = 8;

struct Opened {
    path: PathBuf,
    changed: Option<SystemTime>,
    captions: Arc<Captions>,
}

static OPENED: Mutex<Vec<Opened>> = Mutex::new(Vec::new());

/// The subtitles of the film at `path`, whose index is read once while it is
/// asked for. `None` for a film this process does not read.
pub(super) fn captions(path: &Path) -> Option<Arc<Captions>> {
    let changed = std::fs::metadata(path).and_then(|file| file.modified()).ok();
    let mut opened = OPENED.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some(at) = opened.iter().position(|one| one.path == path && one.changed == changed) {
        let one = opened.remove(at);
        opened.push(one);
        return opened.last().map(|one| Arc::clone(&one.captions));
    }
    drop(opened);
    let captions = Captions::open(path)
        .inspect_err(|unread| debug!(film = %path.display(), %unread, "its subtitles are left to ffmpeg"))
        .ok()?;
    let captions = Arc::new(captions);
    let mut opened = OPENED.lock().unwrap_or_else(PoisonError::into_inner);
    opened.retain(|one| one.path != path);
    if opened.len() >= HELD {
        opened.remove(0);
    }
    opened.push(Opened { path: path.to_owned(), changed, captions: Arc::clone(&captions) });
    Some(captions)
}
