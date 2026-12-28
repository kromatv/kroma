//! TMDB answers kept in the database between asks and across restarts: a page
//! is answered from there at once, and an answer gone stale is read again
//! behind it.

use std::collections::HashSet;
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};
use std::thread::JoinHandle;

use anyhow::Result;
use serde::de::DeserializeOwned;
use serde::Serialize;

use crate::db::tmdb_answers::{keep_tmdb_answer, tmdb_answer, TmdbAnswer};
use crate::db::Pool;

#[cfg(test)]
mod tests;

const KEPT_FOR_MS: i64 = 7 * 24 * 60 * 60_000;

static READING: LazyLock<Mutex<HashSet<String>>> = LazyLock::new(Mutex::default);

/// Where one answer is kept, and how long it is fresh once read.
pub struct Kept<'a> {
    pub key: &'a str,
    pub fresh_ms: i64,
}

/// The answer kept under `kept.key` while it is fresh. One stale but read in
/// the last week is answered too, while `read` runs again behind it, once at a
/// time. With neither, `read` answers now and what it read is kept. A failed
/// read keeps nothing.
pub fn kept<V, F>(pool: &Pool, kept: &Kept<'_>, read: F) -> Result<V>
where
    V: Serialize + DeserializeOwned + Send + 'static,
    F: FnOnce() -> Result<V> + Send + 'static,
{
    let ask = Ask {
        at: At {
            key: kept.key,
            now_ms: kroma_primitives::now_ms(),
        },
        fresh_ms: kept.fresh_ms,
    };
    answered(pool, &ask, read).map(|(value, _)| value)
}

/// Keep `value`, just read from TMDB, under `key`.
pub fn keep<V: Serialize>(pool: &Pool, key: &str, value: &V) {
    let now = At {
        key,
        now_ms: kroma_primitives::now_ms(),
    };
    kept_at(pool, &now, value);
}

struct At<'a> {
    key: &'a str,
    now_ms: i64,
}

struct Ask<'a> {
    at: At<'a>,
    fresh_ms: i64,
}

fn answered<V, F>(pool: &Pool, ask: &Ask<'_>, read: F) -> Result<(V, Option<JoinHandle<()>>)>
where
    V: Serialize + DeserializeOwned + Send + 'static,
    F: FnOnce() -> Result<V> + Send + 'static,
{
    if let Some((value, read_at_ms)) = held(pool, &ask.at) {
        let stale = ask.at.now_ms - read_at_ms >= ask.fresh_ms;
        let behind = if stale {
            read_behind(pool, ask.at.key, read)
        } else {
            None
        };
        return Ok((value, behind));
    }
    let value = read()?;
    kept_at(pool, &ask.at, &value);
    Ok((value, None))
}

fn held<V: DeserializeOwned>(pool: &Pool, at: &At<'_>) -> Option<(V, i64)> {
    let answer = tmdb_answer(pool, at.key).ok().flatten()?;
    if at.now_ms - answer.read_at_ms >= KEPT_FOR_MS {
        return None;
    }
    let value = serde_json::from_str(&answer.body).ok()?;
    Some((value, answer.read_at_ms))
}

fn read_behind<V, F>(pool: &Pool, key: &str, read: F) -> Option<JoinHandle<()>>
where
    V: Serialize + Send + 'static,
    F: FnOnce() -> Result<V> + Send + 'static,
{
    if !reading().insert(key.to_owned()) {
        return None;
    }
    let (pool, key) = (pool.clone(), key.to_owned());
    Some(std::thread::spawn(move || {
        if let Ok(value) = read() {
            keep(&pool, &key, &value);
        }
        reading().remove(&key);
    }))
}

fn kept_at<V: Serialize>(pool: &Pool, at: &At<'_>, value: &V) {
    let keep = || {
        let answer = TmdbAnswer {
            key: at.key.to_owned(),
            read_at_ms: at.now_ms,
            body: serde_json::to_string(value)?,
        };
        keep_tmdb_answer(pool, &answer, at.now_ms - KEPT_FOR_MS)
    };
    let _ = keep().inspect_err(|error| tracing::debug!(%error, "a TMDB answer was not kept"));
}

fn reading() -> MutexGuard<'static, HashSet<String>> {
    READING.lock().unwrap_or_else(PoisonError::into_inner)
}
