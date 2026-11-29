//! The embedder's vector for each phrase a home asks about on every build: a
//! theme's mood and the rows a model named. Kept in the database too, so the
//! first home after a start does not embed them all again.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, PoisonError};

use crate::db::{self, Phrase};
use crate::services::embeddings::{self, Meta};
use crate::services::jobs::now_ms;
use crate::state::SharedState;

const MOST_HELD: usize = 128;
const META_FRESH_FOR_MS: i64 = 60 * 60_000;

struct Held {
    module: String,
    vector: Arc<[f32]>,
}

struct Said {
    module: String,
    meta: Meta,
    at_ms: i64,
}

#[derive(Default)]
pub struct Phrases {
    held: Mutex<HashMap<String, Held>>,
    said: Mutex<Option<Said>>,
}

impl Phrases {
    /// What the module answering the embedder says of its vectors, asked again
    /// after an hour or once another module answers. An answer of no width is
    /// never kept.
    pub fn meta(&self, state: &SharedState) -> Meta {
        self.meta_at(state, now_ms())
    }

    fn meta_at(&self, state: &SharedState, now_ms: i64) -> Meta {
        let Some(module) = state.embedder.answering().into_iter().next() else {
            return Meta::default();
        };
        let mut said = self.said.lock().unwrap_or_else(PoisonError::into_inner);
        let fresh = said
            .as_ref()
            .filter(|s| s.module == module && now_ms - s.at_ms < META_FRESH_FOR_MS);
        if let Some(kept) = fresh {
            return kept.meta;
        }
        let meta = embeddings::meta(&state.embedder);
        *said = (meta.dim > 0).then_some(Said {
            module,
            meta,
            at_ms: now_ms,
        });
        meta
    }

    /// The vector of `phrase`, computed once per module answering the embedder
    /// and per width `dim` it says its vectors have, then reused, across starts
    /// too. Empty when nothing answers or `dim` is `0`, and never kept then.
    pub fn vector(&self, state: &SharedState, dim: usize, phrase: &str) -> Arc<[f32]> {
        let module = match state.embedder.answering().into_iter().next() {
            Some(module) if dim > 0 => module,
            _ => return Arc::from([]),
        };
        if let Some(vector) = self.recall(&module, dim, phrase) {
            return vector;
        }
        let asked = Phrase {
            module: &module,
            dim,
            text: phrase,
        };
        let vector = kept_or_embedded(state, &asked);
        if vector.len() == dim {
            let entry = Held {
                module,
                vector: Arc::clone(&vector),
            };
            self.keep(phrase, entry);
        }
        vector
    }

    fn recall(&self, module: &str, dim: usize, phrase: &str) -> Option<Arc<[f32]>> {
        let held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        held.get(phrase)
            .filter(|h| h.module == module && h.vector.len() == dim)
            .map(|h| Arc::clone(&h.vector))
    }

    fn keep(&self, phrase: &str, entry: Held) {
        let mut held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        if held.len() >= MOST_HELD {
            held.clear();
        }
        held.insert(phrase.to_string(), entry);
    }
}

fn kept_or_embedded(state: &SharedState, phrase: &Phrase) -> Arc<[f32]> {
    if let Ok(Some(kept)) = db::phrase_vector(&state.db, phrase) {
        return kept.into();
    }
    let vector = embeddings::embed(&state.embedder, phrase.text);
    if vector.len() == phrase.dim {
        if let Err(e) = db::keep_phrase_vector(&state.db, phrase, &vector) {
            tracing::warn!(target: "sections", "a phrase vector could not be kept: {e:#}");
        }
    }
    vector.into()
}

#[cfg(test)]
mod tests;
