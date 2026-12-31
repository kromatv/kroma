//! Downloads a phone keeps: a title remuxed, or re-encoded where the phone
//! cannot decode its picture, made once into a file that is then served like
//! any other, with a length, validators and ranges, so a transfer that breaks
//! picks up where it stopped instead of starting over.
//!
//! One file is made at a time, as a background pass: it waits for the media
//! budget, gives way while someone watches, and reads the disk last. A
//! download need not wait for the pass to end: it can follow the file as it is
//! written, under the same `ETag` the finished file has, so that one that breaks
//! before the end goes on from the finished file.
//!
//! A film [`kv1`] reads needs no file: its download is made as it is sent, and is
//! ready at once.

mod audio;
mod follow;
mod here;
mod job;
mod lane;
mod light;
mod made;
mod recipe;
mod shelf;
mod shrunk;
pub mod small;
mod store;
mod transfer;
mod webvtt;

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

pub use audio::{Audio, Sound};
pub use follow::Follow;
pub use lane::Lane;
pub use made::Made;
pub use recipe::{Recipe, Subtitle, Video};
pub use shrunk::Shrunk;

use store::Store;

/// Where one download stands.
#[derive(Clone, Debug, PartialEq)]
pub enum Readiness {
    /// The whole of it can be served.
    Ready { bytes: u64 },
    /// It is being made or waits its turn. `progress` runs from 0 to 1 once the
    /// encoder has said how far it got; `follow` once the file has begun, so a
    /// download can take it as it is written ([`Prepared::follow`]).
    Preparing { progress: Option<f64>, follow: bool },
    /// It is not made here: the source outgrows the budget or the last attempt
    /// failed, so the caller streams it instead.
    StreamOnly,
}

/// The downloads made ahead, kept under one directory.
#[derive(Clone)]
pub struct Prepared(Arc<Store>);

impl Prepared {
    /// The store under `root`, created where missing, with whatever an
    /// interrupted run left half-made cleared away.
    pub fn open(root: PathBuf) -> Self {
        Self(Arc::new(Store::open(root)))
    }

    /// The small pictures kept beside these downloads.
    pub fn small(&self) -> small::Small {
        small::Small(self.0.clone())
    }

    /// The download `recipe` describes, or None while it is not made.
    #[tracing::instrument(level = "trace", skip_all)]
    pub async fn ready(&self, recipe: Recipe) -> Option<Made> {
        self.off_the_reactor(move |store| store.ready(&recipe))
            .await
            .flatten()
    }

    /// Where `recipe` stands, starting its file when nothing is making it.
    /// `budget` caps the bytes kept here, 0 for no cap: files nobody asked for
    /// lately make room first, and a source larger than the whole budget is
    /// streamed instead.
    #[tracing::instrument(level = "trace", skip_all)]
    pub async fn prepare(&self, recipe: Recipe, budget: u64) -> Readiness {
        self.off_the_reactor(move |store| Arc::clone(store).prepare(recipe, budget))
            .await
            .unwrap_or(Readiness::StreamOnly)
    }

    /// The file `recipe` is being made into, to be read as it is written, or
    /// None when nothing is writing it yet.
    #[tracing::instrument(level = "trace", skip_all)]
    pub async fn follow(&self, recipe: Recipe) -> Option<Follow> {
        self.off_the_reactor(move |store| store.writing(&recipe))
            .await
            .flatten()
    }

    /// Deletes what is kept for `recipe`, which whoever asked for it now
    /// has. A transfer that is still reading it goes on to its end.
    #[tracing::instrument(level = "trace", skip_all)]
    pub async fn discard(&self, recipe: Recipe) {
        self.off_the_reactor(move |store| store.discard(&recipe))
            .await;
    }

    /// Stops making light downloads of the film at `input` once nobody takes one,
    /// for whoever asked no longer does.
    pub fn give_up_light(&self, input: &Path) {
        self.0.give_up_light(input);
    }

    /// Deletes what nobody asked for in too long, and answers how many files
    /// that was.
    #[tracing::instrument(level = "trace", skip_all)]
    pub fn clear_idle(&self) -> usize {
        self.0.clear_idle()
    }

    async fn off_the_reactor<T, F>(&self, work: F) -> Option<T>
    where
        T: Send + 'static,
        F: FnOnce(&Arc<Store>) -> T + Send + 'static,
    {
        let store = self.0.clone();
        tokio::task::spawn_blocking(move || work(&store)).await.ok()
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests;
