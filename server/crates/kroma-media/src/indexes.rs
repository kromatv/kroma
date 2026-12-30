//! The indexes of the films whose files hold none. One is made by going through
//! the film, once, and kept for the next time it is opened.

use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, OnceLock, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use kroma_primitives::{file_stamp, short_hash};
use kv1::{Film, Index, Unread, Wanted};
use tracing::{debug, info};

use crate::ffmpeg_gate::{self, Footprint};
use crate::page_cache;
use crate::tmp_file::publish;

static INDEXES: LazyLock<Arc<Indexes>> = LazyLock::new(Arc::default);

/// Has the indexes made from now on written down in `dir`, and those that are
/// there read.
pub fn keep_in(dir: PathBuf) {
    let _ = INDEXES.dir.set(dir);
}

/// Opens the film at `path`. One whose file holds no index is [`Unread::Unindexed`]
/// until it was gone through, which begins behind this.
pub(crate) fn open(path: &Path, asked: &[(usize, Wanted)]) -> Result<Arc<Film>, Unread> {
    INDEXES.open(path, asked)
}

/// Opens it as [`open`] does, and goes through it first where that is what it takes.
/// It is [`Unread::Unindexed`] once `goes_on` said no.
pub(crate) fn open_made(
    path: &Path,
    asked: &[(usize, Wanted)],
    goes_on: &dyn Fn() -> bool,
) -> Result<Arc<Film>, Unread> {
    INDEXES.open_made(path, asked, goes_on)
}

#[derive(Default)]
struct Indexes {
    dir: OnceLock<PathBuf>,
    made: Mutex<HashMap<PathBuf, Made>>,
    under_way: Mutex<HashSet<PathBuf>>,
    turn: Mutex<()>,
}

#[derive(Clone)]
struct Made {
    stamp: String,
    index: Arc<Index>,
}

impl Indexes {
    fn open(
        self: &Arc<Self>,
        path: &Path,
        asked: &[(usize, Wanted)],
    ) -> Result<Arc<Film>, Unread> {
        match Film::open(path, asked) {
            Err(Unread::Unindexed) => match self.known(path) {
                Some(index) => Film::open_by(&index, path, asked),
                None => {
                    self.make_behind(path);
                    Err(Unread::Unindexed)
                }
            },
            opened => opened,
        }
    }

    fn open_made(
        &self,
        path: &Path,
        asked: &[(usize, Wanted)],
        goes_on: &dyn Fn() -> bool,
    ) -> Result<Arc<Film>, Unread> {
        match Film::open(path, asked) {
            Err(Unread::Unindexed) => {
                let index = self.make(path, goes_on).ok_or(Unread::Unindexed)?;
                Film::open_by(&index, path, asked)
            }
            opened => opened,
        }
    }

    fn known(&self, path: &Path) -> Option<Arc<Index>> {
        let stamp = file_stamp(path)?;
        let made = locked(&self.made).get(path).cloned();
        if let Some(made) = made.filter(|made| made.stamp == stamp) {
            return Some(made.index);
        }
        let written = fs::read(self.place_of(path)?).ok()?;
        let index = Index::read(written.strip_prefix(head(&stamp).as_bytes())?)?;
        Some(self.hold(path, stamp, index))
    }

    fn hold(&self, path: &Path, stamp: String, index: Index) -> Arc<Index> {
        let index = Arc::new(index);
        let made = Made { stamp, index: Arc::clone(&index) };
        locked(&self.made).insert(path.to_owned(), made);
        index
    }

    fn place_of(&self, path: &Path) -> Option<PathBuf> {
        let name = format!("{}.index", short_hash(&path.to_string_lossy()));
        Some(self.dir.get()?.join(name))
    }

    fn make_behind(self: &Arc<Self>, path: &Path) {
        if !locked(&self.under_way).insert(path.to_owned()) {
            return;
        }
        let (all, path) = (Arc::clone(self), path.to_owned());
        thread::spawn(move || {
            let begun = Instant::now();
            all.make(&path, &unhurried(begun));
            locked(&all.under_way).remove(&path);
        });
    }

    fn make(&self, path: &Path, goes_on: &dyn Fn() -> bool) -> Option<Arc<Index>> {
        let _turn = locked(&self.turn);
        if let Some(index) = self.known(path) {
            return Some(index);
        }
        let stamp = file_stamp(path)?;
        let _permit = ffmpeg_gate::acquire_cancellable(Footprint::LIGHT, &|| !goes_on())?;
        let begun = Instant::now();
        let index = match Index::of(path, goes_on) {
            Ok(index) => index?,
            Err(unread) => {
                debug!(input = %path.display(), %unread, "no index could be made");
                let begins_nowhere = Index::default();
                return Some(self.hold(path, stamp, begins_nowhere));
            }
        };
        page_cache::release_read(path);
        info!(input = %path.display(), took = ?begun.elapsed(), "made the index its file leaves out");
        self.write(path, &stamp, &index);
        Some(self.hold(path, stamp, index))
    }

    fn write(&self, path: &Path, stamp: &str, index: &Index) {
        let written = [head(stamp).as_bytes(), &index.kept()].concat();
        if let Some(place) = self.place_of(path) {
            publish(&place, |tmp| fs::write(tmp, written).is_ok());
        }
    }
}

fn head(stamp: &str) -> String {
    format!("{stamp}\n")
}

fn unhurried(begun: Instant) -> impl Fn() -> bool {
    const WORK_THEN_REST: Duration = Duration::from_millis(40);
    let rested = Mutex::new(begun);
    move || {
        let mut rested = locked(&rested);
        if rested.elapsed() > WORK_THEN_REST {
            thread::sleep(WORK_THEN_REST);
            *rested = Instant::now();
        }
        true
    }
}

fn locked<T>(held: &Mutex<T>) -> MutexGuard<'_, T> {
    held.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests;
