//! The embedder's vector for each phrase a home asks about on every build: a
//! theme's mood and the rows a model named. Kept in the database too, with what
//! the embedder says of its vectors, so the first home after a start neither
//! embeds them all again nor waits for the module to be up.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, PoisonError};

use serde::{Deserialize, Serialize};

use crate::db::{self, Phrase};
use crate::infra::or_warn::OrWarn as _;
use crate::services::embeddings::{self, Meta};
use crate::services::jobs::now_ms;
use crate::state::SharedState;

const MOST_HELD: usize = 128;
const META_FRESH_FOR_MS: i64 = 60 * 60_000;

struct Held {
    module: String,
    vector: Arc<[f32]>,
}

/// The setting that keeps what the embedder last said across starts.
pub const SAID_KEY: &str = "embedder.said";

#[derive(Clone, PartialEq, Serialize, Deserialize)]
struct Said {
    module: String,
    #[serde(flatten)]
    meta: Meta,
}

#[derive(Default)]
pub struct Phrases {
    held: Mutex<HashMap<String, Held>>,
    said: Mutex<Option<(Said, i64)>>,
}

impl Phrases {
    /// What the module answering the embedder says of its vectors, asked again
    /// after an hour or once another module answers. What it said before the
    /// last start counts until [`Self::ask_again`]. An answer of no width is
    /// never kept.
    pub fn meta(&self, state: &SharedState) -> Meta {
        self.meta_at(state, now_ms())
    }

    fn meta_at(&self, state: &SharedState, now_ms: i64) -> Meta {
        let Some(module) = answering(state) else {
            return Meta::default();
        };
        let mut said = self.said.lock().unwrap_or_else(PoisonError::into_inner);
        if said.is_none() {
            *said = said_before(state).map(|before| (before, now_ms));
        }
        let fresh = said
            .as_ref()
            .filter(|(s, at_ms)| s.module == module && now_ms - at_ms < META_FRESH_FOR_MS);
        if let Some((kept, _)) = fresh {
            return kept.meta;
        }
        let asked = ask(state, module);
        *said = asked.clone().map(|asked| (asked, now_ms));
        asked.map(|asked| asked.meta).unwrap_or_default()
    }

    /// Asks the module answering the embedder what it says of its vectors now
    /// that it is up, and whether it is something else than what the homes were
    /// built with.
    pub fn ask_again(&self, state: &SharedState) -> bool {
        let kept = said_before(state);
        let Some(asked) = answering(state).and_then(|module| ask(state, module)) else {
            return false;
        };
        let mut said = self.said.lock().unwrap_or_else(PoisonError::into_inner);
        let before = said
            .replace((asked.clone(), now_ms()))
            .map(|(before, _)| before);
        before.or(kept) != Some(asked)
    }

    /// The vector of `phrase`, computed once per module answering the embedder
    /// and per width `dim` it says its vectors have, then reused, across starts
    /// too. Empty when nothing answers or `dim` is `0`, and never kept then.
    pub fn vector(&self, state: &SharedState, dim: usize, phrase: &str) -> Arc<[f32]> {
        let module = match answering(state) {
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

fn answering(state: &SharedState) -> Option<String> {
    state.embedder.answering().into_iter().next()
}

fn said_before(state: &SharedState) -> Option<Said> {
    serde_json::from_value(state.settings.get(SAID_KEY)).ok()
}

fn ask(state: &SharedState, module: String) -> Option<Said> {
    let meta = embeddings::meta(&state.embedder);
    let said = Some(Said { module, meta }).filter(|said| said.meta.dim > 0)?;
    if said_before(state).as_ref() != Some(&said) {
        let kept = state
            .settings
            .set_internal(&state.db, SAID_KEY, serde_json::json!(said));
        kept.or_warn("what the embedder says of its vectors is asked again at the next start");
    }
    Some(said)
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
