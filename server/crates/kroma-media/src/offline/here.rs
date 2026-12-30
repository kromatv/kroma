//! Downloads this process makes while it sends them. A film tells how long its
//! download is before any of it is read, so one is ready as soon as it is asked
//! for, and nothing of it is written but a few kilobytes of what was learned of
//! the film.

mod notes;
mod texts;

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use kv1::{Text, Unread, Whole};
use tracing::{debug, info, warn};

use super::lock;
use super::recipe::{Recipe, Video};
use super::store::RETRY_AFTER;
use crate::VideoEngine;
use crate::ffmpeg_gate::{self, Footprint};
use crate::{indexes, page_cache};
use crate::subtitles::Reading;
use notes::Notes;
use texts::{texts, unread};

const IDLE: Duration = Duration::from_secs(3600);

/// How a download stands with this process.
pub(super) enum Standing {
    /// It can be sent, and has this many bytes.
    Ready(Arc<Whole>, u64),
    /// The film has to be [gone through](Here::learn) first.
    Unknown,
    /// It is left to ffmpeg.
    Left,
}

pub(super) struct Here {
    root: PathBuf,
    films: Mutex<HashMap<String, Opened>>,
    refused: Mutex<HashMap<String, Instant>>,
    turn: Mutex<()>,
}

struct Opened {
    whole: Arc<Whole>,
    silent: Vec<usize>,
    used: Instant,
}

impl Here {
    pub(super) fn new(root: &Path) -> Self {
        Self {
            root: root.to_owned(),
            films: Mutex::default(),
            refused: Mutex::default(),
            turn: Mutex::default(),
        }
    }

    #[tracing::instrument(level = "trace", skip_all, name = "offline::here")]
    pub(super) fn standing(&self, key: &str, recipe: &Recipe) -> Standing {
        if !self.may_read(key, recipe) {
            return Standing::Left;
        }
        if let Some(whole) = self.held(key) {
            return of(whole);
        }
        let film = match indexes::open(&recipe.input, &recipe.audio.wanted()) {
            Ok(film) => film,
            Err(Unread::Unindexed) => return Standing::Unknown,
            Err(unread) => {
                debug!(input = %recipe.input.display(), %unread, "a download is left to ffmpeg");
                return Standing::Left;
            }
        };
        let Notes { silent, learned } = Notes::read(&self.root, key);
        match texts(&recipe.subtitles, &silent) {
            Some(texts) => of(self.hold(key, silent, Whole::new(film, texts, &learned))),
            None => Standing::Unknown,
        }
    }

    /// Reads the lines out of the film of `recipe` where that was not done yet, and
    /// goes through the film where it does not tell how much it holds.
    pub(super) fn learn(&self, key: &str, recipe: &Recipe) -> Result<(), String> {
        let _turn = lock(&self.turn);
        let _ = indexes::open_made(&recipe.input, &[], &|| true);
        let silent = read_out(recipe)?;
        let notes = Notes { silent, ..Notes::read(&self.root, key) };
        notes.write(&self.root, key);
        if let Standing::Unknown = self.standing(key, recipe) {
            let whole = self.held(key).ok_or("its lines cannot be read out of it")?;
            let _permit = ffmpeg_gate::acquire(Footprint::LIGHT);
            let _read = page_cache::release_while_reading(&recipe.input);
            whole.count(|| true).map_err(|error| error.to_string())?;
        }
        self.note(key);
        Ok(())
    }

    /// How much of the film for `key` was gone through, from 0 to 1.
    pub(super) fn known(&self, key: &str) -> Option<f64> {
        Some(self.held(key)?.known())
    }

    /// Writes down what is known of the film for `key`, for it not to be read again
    /// where a transfer goes on after the server was started again.
    pub(super) fn note(&self, key: &str) {
        let noted = lock(&self.films).get(key).map(|opened| Notes {
            silent: opened.silent.clone(),
            learned: opened.whole.learned(),
        });
        if let Some(notes) = noted {
            notes.write(&self.root, key);
        }
    }

    /// Closes the film for `key`, which turned out to be longer than it said. It is
    /// opened again with what was learned of it, and says so.
    pub(super) fn correct(&self, key: &str) {
        info!(key, "a film holds more than it says; its download is told anew");
        self.note(key);
        lock(&self.films).remove(key);
    }

    /// Leaves the download for `key` to ffmpeg for a while.
    pub(super) fn refuse(&self, key: &str, error: &str) {
        warn!(key, error, "a film could not be read; its download is left to ffmpeg");
        lock(&self.refused).insert(key.to_owned(), Instant::now());
        self.forget(key);
    }

    pub(super) fn forget(&self, key: &str) {
        lock(&self.films).remove(key);
        Notes::remove(&self.root, key);
    }

    fn may_read(&self, key: &str, recipe: &Recipe) -> bool {
        let mut refused = lock(&self.refused);
        refused.retain(|_, at| at.elapsed() < RETRY_AFTER);
        let is_kept = matches!(recipe.video, Video::Copy { .. });
        recipe.engine == VideoEngine::Kv1 && is_kept && !refused.contains_key(key)
    }

    fn held(&self, key: &str) -> Option<Arc<Whole>> {
        let mut films = lock(&self.films);
        films.retain(|_, film| film.used.elapsed() < IDLE || Arc::strong_count(&film.whole) > 1);
        let film = films.get_mut(key)?;
        film.used = Instant::now();
        Some(film.whole.clone())
    }

    // The one held already where two callers opened the film at once.
    fn hold(&self, key: &str, silent: Vec<usize>, whole: Arc<Whole>) -> Arc<Whole> {
        let opened = Opened { whole, silent, used: Instant::now() };
        lock(&self.films).entry(key.to_owned()).or_insert(opened).whole.clone()
    }
}

/// The lines of each of the subtitles of `recipe`, read out of its film first where
/// that was not done yet.
pub(super) fn lines(recipe: &Recipe) -> Result<Vec<Text>, String> {
    let silent = read_out(recipe)?;
    texts(&recipe.subtitles, &silent).ok_or_else(|| "its lines cannot be read out of it".to_owned())
}

// The streams of the film that turn out to hold no line.
fn read_out(recipe: &Recipe) -> Result<Vec<usize>, String> {
    let missing = unread(&recipe.subtitles);
    if !missing.is_empty() {
        let input = recipe.input.to_string_lossy();
        Reading { engine: recipe.engine, cancel: &|| false }.write(&input, &missing)?;
    }
    Ok(unread(&recipe.subtitles).into_iter().map(|(index, _)| index).collect())
}

fn of(whole: Arc<Whole>) -> Standing {
    match whole.bytes() {
        Some(bytes) => Standing::Ready(whole, bytes),
        None => Standing::Unknown,
    }
}
