//! Per-title **AI suggestions** for the detail page: hand the model the seed
//! title and the library's titles that stand near it, and let it pick the ones a
//! fan would enjoy. The API caches the result (`db::item_suggestions`); this is
//! just the generation logic.

use std::collections::HashMap;

use anyhow::Result;
use serde::Deserialize;
use serde_json::Value;

use crate::db::TitleFull;
use crate::i18n;
use crate::services::llm::{in_each_language, text_shape, Question};
use crate::state::SharedState;

mod cache;
mod near;

pub use cache::{covers, regenerate};
use near::Near;

const MIN_MEMBERS: usize = 4;
const MOST_MEMBERS: usize = 15;
const NO_JSON: &str = "the reply holds no JSON to read";

/// A generated suggestion: a localized one-line reason per language + resolved
/// member ids.
pub struct Suggestion {
    pub reasons: HashMap<String, String>,
    pub ids: Vec<String>,
}

/// Generate AI suggestions for one seed item. `Ok(Some)` on success; `Ok(None)`
/// when the LLM is unconfigured, the seed is unknown, too few titles stand near
/// it, or the reply was unusable / too thin; `Err` only on a hard LLM failure so
/// the caller can cache `None` for a day but retry on `Err`.
pub fn suggest_for(
    state: &SharedState,
    seed_id: &str,
    max_tokens: u32,
) -> Result<Option<Suggestion>> {
    let llm = crate::infra::llm::from_settings(&state.settings);
    if !llm.available() {
        return Ok(None);
    }
    let Some(seed) = crate::db::get_title(&state.db, seed_id)? else {
        return Ok(None);
    };
    let near = Near::to(state, &seed.id, MOST_MEMBERS)?;
    if near.len() < MIN_MEMBERS {
        return Ok(None);
    }
    let question = Question {
        llm: llm.as_ref(),
        system: &rules(),
        user: &about(&seed, &near),
        max_tokens,
    };
    let answer = question.read_with(|reply| parse(reply).ok_or(NO_JSON))?;
    Ok(answered(&seed.id, &near, answer))
}

fn answered(
    seed_id: &str,
    near: &Near,
    answer: std::result::Result<Spec, &str>,
) -> Option<Suggestion> {
    let spec = answer
        .inspect_err(|problem| tracing::warn!(item = %seed_id, "AI suggestion dropped: {problem}"))
        .ok()?;
    let mut ids = near.chosen(&spec.members);
    if ids.len() < MIN_MEMBERS {
        tracing::info!(item = %seed_id, named = spec.members.len(), held = ids.len(), "AI suggestion dropped: too few titles of the list");
        return None;
    }
    ids.truncate(MOST_MEMBERS);
    Some(Suggestion {
        reasons: written(spec.reason),
        ids,
    })
}

fn written(reason: HashMap<String, String>) -> HashMap<String, String> {
    let said = reason
        .into_iter()
        .map(|(locale, text)| (locale, text.trim().to_string()))
        .filter(|(_, text)| !text.is_empty());
    i18n::content_keyed(said)
}

fn rules() -> String {
    let reason = text_shape();
    let codes = in_each_language(str::to_string);
    format!(
        "You are the resident film & TV concierge of a personal library. You are given one title \
         the viewer is looking at and a numbered list of other titles of this library that stand \
         near it, the nearest first. Choose the ones a fan of it would enjoy most: same director \
         or cast, kindred genre, era or mood.\n\
         Reply with STRICT JSON only, no prose, no markdown, no fences:\n\
         {{\"reason\":{reason},\"members\":[number]}}\n\
         - \"members\": the numbers of 8-{MOST_MEMBERS} titles of the list, the best first; only \
         numbers that are on the list.\n\
         - \"reason\" is an object keyed by language code ({codes}); provide every listed language, \
         ONE short clause each on what ties them to the title."
    )
}

fn about(seed: &TitleFull, near: &Near) -> String {
    let year = seed
        .year
        .map(|year| format!(" ({year})"))
        .unwrap_or_default();
    let overview: String = seed
        .overview
        .iter()
        .flat_map(|text| text.chars())
        .take(280)
        .collect();
    format!(
        "The title: \"{}\"{year}\n- genres: {}\n- director: {}\n- cast: {}\n- synopsis: {}\n\n\
         The list:\n{}\nReturn the JSON now.",
        seed.title,
        or_dash(&seed.genres.join(", ")),
        or_dash(&seed.directors.join(", ")),
        or_dash(&seed.cast[..seed.cast.len().min(5)].join(", ")),
        or_dash(&overview),
        near.listed(),
    )
}

fn or_dash(text: &str) -> &str {
    if text.trim().is_empty() { "-" } else { text }
}

// `reason` is a locale-keyed object (`{"en":…,"fr":…}`) over the supported
// languages, as the model returns it.
#[derive(Deserialize, Default)]
#[serde(default)]
struct Spec {
    reason: HashMap<String, String>,
    members: Vec<Value>,
}

// Parses the outermost object, tolerating a fenced / prefixed reply.
fn parse(text: &str) -> Option<Spec> {
    let start = text.find('{')?;
    let end = text.rfind('}')?;
    if end <= start {
        return None;
    }
    super::from_model_json(&text[start..=end]).ok()
}

#[cfg(test)]
mod tests;
