//! The registry documents read last, kept so that a page is drawn from memory
//! and they are read again behind it.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use futures_util::future::join_all;
use serde_json::Value;

use crate::Supervisor;

// Long enough to cover one admin interaction (plan, toggle, install), short
// enough that a freshly published catalog is what an install resolves against.
const FRESH_FOR: Duration = Duration::from_secs(15);
const KEPT_FOR: Duration = Duration::from_secs(24 * 60 * 60);

/// How old a registry document may be for whoever reads it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Age {
    /// Read from its registry within the last seconds: what an install or an
    /// update resolves against.
    Fresh,
    /// Whatever the last read gave, its failure included, however long ago. Only
    /// a document never read before is waited for.
    Kept,
}

type Read = Result<Arc<Value>, String>;

struct Kept {
    read: Read,
    read_at: Instant,
    asked_at: Instant,
}

impl Kept {
    fn is_fresh(&self) -> bool {
        self.read_at.elapsed() < FRESH_FOR
    }

    fn answers(&self, age: Age) -> bool {
        age == Age::Kept || (self.read.is_ok() && self.is_fresh())
    }
}

#[derive(Default)]
pub(crate) struct Documents {
    kept: Mutex<HashMap<String, Kept>>,
    reading_again: tokio::sync::Mutex<()>,
}

impl Documents {
    fn kept(&self) -> MutexGuard<'_, HashMap<String, Kept>> {
        self.kept.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn get(&self, url: &str, age: Age) -> Option<Read> {
        let mut kept = self.kept();
        let document = kept.get_mut(url)?;
        document.asked_at = Instant::now();
        document.answers(age).then(|| document.read.clone())
    }

    /// Whether `read` is not what was kept before.
    fn keep(&self, url: &str, read: &Read) -> bool {
        let now = Instant::now();
        let mut kept = self.kept();
        let last = kept.get(url);
        let changed = last.is_none_or(|last| last.read != *read);
        let asked_at = last.map_or(now, |last| last.asked_at);
        let document = Kept {
            read: read.clone(),
            read_at: now,
            asked_at,
        };
        kept.insert(url.to_string(), document);
        changed
    }

    #[cfg(any(test, feature = "testing"))]
    pub(crate) fn grow_old(&self) {
        for document in self.kept().values_mut() {
            document.read_at = Instant::now()
                .checked_sub(FRESH_FOR)
                .unwrap_or(document.read_at);
        }
    }

    fn overdue(&self) -> Vec<String> {
        let mut kept = self.kept();
        kept.retain(|_, document| document.asked_at.elapsed() < KEPT_FOR);
        kept.iter()
            .filter(|(_, document)| !document.is_fresh())
            .map(|(url, _)| url.clone())
            .collect()
    }
}

impl Supervisor {
    /// The registry document at `url`, a document's own address or a registry's
    /// root, no older than `age` lets it be.
    pub async fn catalog_document(&self, url: &str, age: Age) -> anyhow::Result<Arc<Value>> {
        let read = match self.documents.get(url, age) {
            Some(read) => read,
            None => self.read_document(url).await.0,
        };
        read.map_err(anyhow::Error::msg)
    }

    /// Reads again every document that was answered from memory and is no longer
    /// fresh, and says whether one of them changed. At once `false` while another
    /// call is at it.
    pub async fn read_catalogs_again(&self) -> bool {
        let Ok(_alone) = self.documents.reading_again.try_lock() else {
            return false;
        };
        let overdue = self.documents.overdue();
        let reads = overdue.iter().map(|url| self.read_document(url));
        join_all(reads).await.iter().any(|(_, changed)| *changed)
    }

    async fn read_document(&self, url: &str) -> (Read, bool) {
        let read = self.fetch_catalog(url).await;
        let read = read.map(Arc::new).map_err(|error| format!("{error:#}"));
        let changed = self.documents.keep(url, &read);
        (read, changed)
    }
}

#[cfg(test)]
mod tests;
