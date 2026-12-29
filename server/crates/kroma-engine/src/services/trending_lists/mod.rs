//! The provider's trending lists the discover pages walk through: each one read
//! deep in a single pass, so its pages share one ranking, and held for an hour.
//! So is the first page of films and shows together, which the discover rails show.

mod read;
#[cfg(test)]
mod tests;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::thread::JoinHandle;

use crate::infra::metadata::discover::{DiscoverHit, DiscoverPage, DiscoverScope};
use crate::infra::metadata::Reader;
use crate::services::jobs::now_ms;

/// How many titles one page of a trending list holds.
pub const PAGE_SIZE: usize = 60;

/// Where a trending list is read from, and which one it is.
#[derive(Debug, Clone)]
pub struct Source {
    pub key: String,
    pub language: String,
    pub scope: DiscoverScope,
}

impl Source {
    pub fn reader(&self) -> Reader<'_> {
        Reader::new(&self.key, &self.language)
    }

    fn list(&self, now_ms: i64) -> anyhow::Result<Held<Hits>> {
        read::list(&|number| self.reader().trending(self.scope, number), now_ms)
    }

    fn first_page(&self, now_ms: i64) -> anyhow::Result<Held<DiscoverPage>> {
        read::first_page(self.reader().trending(self.scope, 1), now_ms)
    }
}

type Hits = Vec<DiscoverHit>;
type Kept<T> = Mutex<Vec<(DiscoverScope, String, Arc<List<T>>)>>;

#[derive(Default)]
pub struct TrendingLists {
    lists: Kept<Hits>,
    first_pages: Kept<DiscoverPage>,
}

impl TrendingLists {
    /// One page of `source`'s list, clamped into the pages the list has. Only
    /// the first read of a list waits on the provider, and fails when the
    /// provider cannot give its first page. A list older than an hour is
    /// answered as it is and read again in the background.
    #[tracing::instrument(level = "trace", skip_all, name = "TrendingLists::page")]
    pub fn page(&self, source: &Source, page: u32) -> anyhow::Result<DiscoverPage> {
        let hits = kept(&self.lists, source).get(source, Source::list)?;
        Ok(slice(&hits, page))
    }

    /// The provider's own first page of `source`, held like a list.
    #[tracing::instrument(level = "trace", skip_all, name = "TrendingLists::first_page")]
    pub fn first_page(&self, source: &Source) -> anyhow::Result<DiscoverPage> {
        let page = kept(&self.first_pages, source).get(source, Source::first_page)?;
        Ok(DiscoverPage::clone(&page))
    }

    /// Read the films and the shows lists in `language` in the background, each
    /// one that nothing is held for and nobody is reading, so the first page
    /// asked of them does not wait on the provider. Never blocks. Returns the
    /// reads it started.
    pub fn warm(&self, key: &str, language: &str) -> Vec<JoinHandle<()>> {
        [DiscoverScope::Movies, DiscoverScope::Shows]
            .into_iter()
            .filter_map(|scope| {
                self.warm_list(Source {
                    key: key.to_owned(),
                    language: language.to_owned(),
                    scope,
                })
            })
            .collect()
    }

    fn warm_list(&self, source: Source) -> Option<JoinHandle<()>> {
        let list = kept(&self.lists, &source);
        let cold = list.held.try_lock().is_ok_and(|held| held.is_none());
        cold.then(|| {
            std::thread::spawn(move || {
                let _ = list.get(&source, Source::list);
            })
        })
    }
}

fn kept<T>(lists: &Kept<T>, source: &Source) -> Arc<List<T>> {
    let mut lists = lock(lists);
    let known = lists
        .iter()
        .find(|(scope, language, _)| *scope == source.scope && *language == source.language);
    if let Some((.., list)) = known {
        return Arc::clone(list);
    }
    let list = Arc::<List<T>>::default();
    lists.push((source.scope, source.language.clone(), Arc::clone(&list)));
    list
}

struct List<T> {
    held: Mutex<Option<Held<T>>>,
    reading: AtomicBool,
}

impl<T> Default for List<T> {
    fn default() -> Self {
        Self {
            held: Mutex::default(),
            reading: AtomicBool::default(),
        }
    }
}

struct Held<T> {
    read: Arc<T>,
    until_ms: i64,
}

type Read<T> = fn(&Source, i64) -> anyhow::Result<Held<T>>;

impl<T: Send + Sync + 'static> List<T> {
    fn get(self: &Arc<Self>, source: &Source, read: Read<T>) -> anyhow::Result<Arc<T>> {
        let mut held = lock(&self.held);
        let Some(Held {
            read: value,
            until_ms,
        }) = &*held
        else {
            let first = read(source, now_ms())?;
            let value = Arc::clone(&first.read);
            *held = Some(first);
            return Ok(value);
        };
        let (value, stale) = (Arc::clone(value), now_ms() >= *until_ms);
        drop(held);
        if stale {
            self.read_again(source.clone(), read);
        }
        Ok(value)
    }

    fn read_again(self: &Arc<Self>, source: Source, read: Read<T>) -> Option<JoinHandle<()>> {
        if self.reading.swap(true, Ordering::AcqRel) {
            return None;
        }
        let list = Arc::clone(self);
        Some(std::thread::spawn(move || {
            let now = now_ms();
            list.settle(read(&source, now), now);
            list.reading.store(false, Ordering::Release);
        }))
    }

    fn settle(&self, read: anyhow::Result<Held<T>>, now_ms: i64) {
        let mut held = lock(&self.held);
        match read {
            Ok(read) => *held = Some(read),
            Err(_) => held.iter_mut().for_each(|stale| stale.until_ms = now_ms + read::RETRY_AFTER_MS),
        }
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

fn slice(hits: &[DiscoverHit], page: u32) -> DiscoverPage {
    let total_pages = hits.chunks(PAGE_SIZE).len().max(1);
    let at = (page as usize).clamp(1, total_pages);
    DiscoverPage {
        hits: hits
            .chunks(PAGE_SIZE)
            .nth(at - 1)
            .map(<[_]>::to_vec)
            .unwrap_or_default(),
        page: at as u32,
        total_pages: total_pages as u32,
    }
}
