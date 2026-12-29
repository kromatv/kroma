//! Where the files of a session are read from: the folder ffmpeg writes them in,
//! or the film itself, out of which each is made when it is asked for.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError};
use std::thread::available_parallelism;
use std::time::Instant;

use kv1::Showing;
use tokio::io::AsyncReadExt;
use tokio::sync::Semaphore;
use tokio::task::spawn_blocking;
use tracing::warn;

use super::naming::{INIT, seg_index, seg_name};
use super::prelude;
use super::produced::PLAYLIST;
use super::progress::{self, Progress};

#[derive(Clone)]
pub(super) enum Shelf {
    Folder(PathBuf),
    Film(Arc<Film>),
}

/// A film cut in pieces, each made when it is asked for.
pub(super) struct Film {
    showing: Arc<Showing>,
    cut: Cut,
    in_parts: Mutex<Option<InParts>>,
    made: Made,
}

/// The segment a player asks for in parts, one after the other. Any other is
/// asked for once, and ten seconds of 4K are too much to keep for each player.
struct InParts {
    idx: u64,
    bytes: Option<Arc<Vec<u8>>>,
}

enum Cut {
    AtKeyframes,
    Prelude(Mutex<Option<Arc<Vec<Piece>>>>),
}

/// How long a piece lasts, and its bytes.
type Piece = (f64, Vec<u8>);

/// What was made of a film so far, and how long it took.
#[derive(Default)]
struct Made {
    pieces: AtomicU64,
    bytes: AtomicU64,
    film_ms: AtomicU64,
    spent_us: AtomicU64,
}

impl Shelf {
    pub(super) fn of(showing: &Arc<Showing>) -> Self {
        Self::cut(showing, Cut::AtKeyframes)
    }

    fn cut(showing: &Arc<Showing>, cut: Cut) -> Self {
        Self::Film(Arc::new(Film {
            showing: showing.clone(),
            cut,
            in_parts: Mutex::default(),
            made: Made::default(),
        }))
    }

    /// The [`prelude`] that goes with what is here.
    pub(super) fn prelude(&self) -> Self {
        match self {
            Self::Folder(dir) => Self::Folder(dir.join(prelude::DIR)),
            Self::Film(film) => Self::cut(&film.showing, Cut::Prelude(Mutex::default())),
        }
    }

    /// The file `name`, or `None` for one that is not there, or not yet.
    pub(super) async fn read(&self, name: &str) -> Option<Vec<u8>> {
        match self {
            Self::Folder(dir) => tokio::fs::read(dir.join(name)).await.ok(),
            Self::Film(film) => film.clone().file(name).await,
        }
    }

    /// The first `most` bytes of the file `name`.
    pub(super) async fn head(&self, name: &str, most: u64) -> Option<Vec<u8>> {
        let Self::Folder(dir) = self else {
            let mut head = self.read(name).await?;
            head.truncate(usize::try_from(most).unwrap_or(usize::MAX));
            return Some(head);
        };
        let file = tokio::fs::File::open(dir.join(name)).await.ok()?;
        let mut head = Vec::new();
        file.take(most).read_to_end(&mut head).await.ok()?;
        Some(head)
    }

    pub(super) async fn text(&self, name: &str) -> Option<String> {
        String::from_utf8(self.read(name).await?).ok()
    }

    /// The segment at `idx` for its pictures alone.
    pub(super) async fn pictures(&self, idx: u64) -> Option<Vec<u8>> {
        match self {
            Self::Folder(_) => self.read(&seg_name(idx)).await,
            Self::Film(film) => {
                let showing = film.showing.clone();
                let index = usize::try_from(idx).ok()?;
                spawn_blocking(move || showing.pictures(index).ok()?).await.ok()?
            }
        }
    }

    /// Whether the segment at `idx` may lean on something only one before it
    /// says.
    pub(super) async fn leans_back(&self, idx: u64) -> bool {
        match self {
            Self::Folder(_) => true,
            Self::Film(film) => {
                let showing = film.showing.clone();
                let index = usize::try_from(idx).unwrap_or(usize::MAX);
                let leans = spawn_blocking(move || showing.leans_back(index));
                leans.await.is_ok_and(|leans| leans.unwrap_or(true))
            }
        }
    }

    /// Whether any segment can be asked for, and begun at, for as long as the
    /// session lives.
    pub(super) async fn is_whole(&self) -> bool {
        let Self::Film(film) = self else {
            return false;
        };
        let showing = film.showing.clone();
        let anywhere = spawn_blocking(move || showing.starts_anywhere());
        anywhere.await.is_ok_and(|anywhere| anywhere.unwrap_or(false))
    }

    pub(super) fn folder(&self) -> Option<&Path> {
        match self {
            Self::Folder(dir) => Some(dir),
            Self::Film(_) => None,
        }
    }

    /// How far it has come, where there is no ffmpeg to say so itself.
    pub(super) fn progress(&self) -> Progress {
        match self {
            Self::Folder(dir) => progress::read(dir).unwrap_or_default(),
            Self::Film(film) => film.made.progress(),
        }
    }

    /// How many segments were made out of the film, and how many bytes they are.
    pub(super) fn given(&self) -> (u64, u64) {
        match self {
            Self::Folder(_) => (0, 0),
            Self::Film(film) => (
                film.made.pieces.load(Ordering::Relaxed),
                film.made.bytes.load(Ordering::Relaxed),
            ),
        }
    }

    /// Says that a part of the segment at `idx` is about to be read, the last one or
    /// one that others come after.
    pub(super) fn taken_apart(&self, idx: u64, is_last: bool) {
        let Self::Film(film) = self else {
            return;
        };
        let mut in_parts = locked(&film.in_parts);
        match in_parts.as_ref() {
            Some(held) if held.idx == idx => {}
            _ if is_last => *in_parts = None,
            _ => *in_parts = Some(InParts { idx, bytes: None }),
        }
    }

    /// Lets go of what is only kept to be given twice.
    pub(super) fn forget(&self) {
        if let Self::Film(film) = self {
            *locked(&film.in_parts) = None;
            if let Cut::Prelude(pieces) = &film.cut {
                *locked(pieces) = None;
            }
        }
    }
}

impl Film {
    async fn file(self: Arc<Self>, name: &str) -> Option<Vec<u8>> {
        match (name, &self.cut) {
            (INIT, _) => Some(self.showing.init()),
            (PLAYLIST, _) => Some(self.playlist().await?.into_bytes()),
            (_, Cut::AtKeyframes) => self.segment(seg_index(name)?).await,
            (_, Cut::Prelude(_)) => self.piece(seg_index(name)?).await,
        }
    }

    async fn piece(self: Arc<Self>, idx: u64) -> Option<Vec<u8>> {
        let pieces = self.opening().await?;
        let (_, bytes) = pieces.get(usize::try_from(idx).ok()?)?;
        Some(bytes.clone())
    }

    async fn playlist(self: Arc<Self>) -> Option<String> {
        let named = |index| seg_name(index as u64);
        if let Cut::AtKeyframes = self.cut {
            return Some(Showing::playlist(INIT, self.showing.lasting(), named));
        }
        let pieces = self.opening().await?;
        let lasting = pieces.iter().map(|(seconds, _)| *seconds);
        Some(Showing::playlist(INIT, lasting, named))
    }

    async fn segment(self: Arc<Self>, idx: u64) -> Option<Vec<u8>> {
        if let Some(bytes) = self.held(idx) {
            return Some(bytes.to_vec());
        }
        let index = usize::try_from(idx).ok()?;
        let film = self.clone();
        let made = self.told(making(move || film.made.timed(|| film.showing.piece(index))).await?)??;
        self.made.count(made.len(), self.showing.lasting().nth(index).unwrap_or(0.0));
        if let Some(held) = locked(&self.in_parts).as_mut().filter(|held| held.idx == idx) {
            held.bytes = Some(Arc::new(made.clone()));
        }
        Some(made)
    }

    fn held(&self, idx: u64) -> Option<Arc<Vec<u8>>> {
        let in_parts = locked(&self.in_parts);
        in_parts.as_ref().filter(|held| held.idx == idx)?.bytes.clone()
    }

    async fn opening(self: Arc<Self>) -> Option<Arc<Vec<Piece>>> {
        let Cut::Prelude(kept) = &self.cut else {
            return None;
        };
        if let Some(pieces) = locked(kept).as_ref() {
            return Some(pieces.clone());
        }
        let film = self.clone();
        let made = making(move || film.showing.opening(prelude::PIECE_SECONDS, prelude::PIECES));
        let pieces = Arc::new(self.told(made.await?)?);
        *locked(kept) = Some(pieces.clone());
        Some(pieces)
    }

    fn told<T>(&self, made: std::io::Result<T>) -> Option<T> {
        made.inspect_err(|error| warn!(%error, "a piece of a film could not be made")).ok()
    }
}

impl Made {
    fn timed<T>(&self, make: impl FnOnce() -> T) -> T {
        let begun = Instant::now();
        let made = make();
        let spent = u64::try_from(begun.elapsed().as_micros()).unwrap_or(u64::MAX);
        self.spent_us.fetch_add(spent, Ordering::Relaxed);
        made
    }

    fn count(&self, bytes: usize, seconds: f64) {
        self.pieces.fetch_add(1, Ordering::Relaxed);
        self.bytes.fetch_add(bytes as u64, Ordering::Relaxed);
        self.film_ms.fetch_add((seconds * 1000.0) as u64, Ordering::Relaxed);
    }

    fn progress(&self) -> Progress {
        let film_ms = self.film_ms.load(Ordering::Relaxed);
        let spent_us = self.spent_us.load(Ordering::Relaxed).max(1);
        Progress {
            speed: (film_ms * 1000) as f32 / spent_us as f32,
            out_time_ms: film_ms,
            ..Progress::default()
        }
    }
}

// As many pieces at a time as there are processors to make them: a piece is held
// twice while it is made, which is a hundred megabytes and more in 4K.
async fn making<T: Send + 'static>(make: impl FnOnce() -> T + Send + 'static) -> Option<T> {
    static PLACES: LazyLock<Semaphore> =
        LazyLock::new(|| Semaphore::new(available_parallelism().map_or(1, usize::from)));
    let _place = PLACES.acquire().await.ok()?;
    spawn_blocking(make).await.ok()
}

fn locked<T>(kept: &Mutex<T>) -> MutexGuard<'_, T> {
    kept.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
pub(super) mod testing;
#[cfg(test)]
mod tests;
