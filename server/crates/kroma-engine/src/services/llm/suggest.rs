//! Per-title **AI suggestions** for the detail page: hand the model the seed
//! title's data + the catalog connector and let it pick library titles a fan
//! would enjoy, returning resolved member ids. The API caches the result
//! (`db::item_suggestions`); this is just the generation logic.

use std::collections::HashMap;

use anyhow::Result;
use serde::Deserialize;

use crate::db::TitleFull;
use crate::i18n;
use crate::infra::llm::{ToolBox, ToolRun};
use crate::services::llm::{CatalogTools, in_each_language, text_shape};
use crate::state::SharedState;

mod cache;

pub use cache::{covers, regenerate};

// A few `find_titles` calls then the JSON reply; smaller than curate's
// catalog-wide pass.
const MAX_TOOL_STEPS: usize = 12;
const MIN_MEMBERS: usize = 4;

/// A generated suggestion: a localized one-line reason per language + resolved
/// member ids.
pub struct Suggestion {
    pub reasons: HashMap<String, String>,
    pub ids: Vec<String>,
}

/// Generate AI suggestions for one seed item. `Ok(Some)` on success; `Ok(None)`
/// when the LLM is unconfigured / can't tool-call, the seed is unknown, or the
/// reply was unusable / too thin; `Err` only on a hard LLM failure so the
/// caller can cache `None` for a day but retry on `Err`.
pub fn suggest_for(
    state: &SharedState,
    seed_id: &str,
    max_tokens: u32,
) -> Result<Option<Suggestion>> {
    let Some(seed) = crate::db::get_title(&state.db, seed_id)? else {
        return Ok(None);
    };
    let Some(spec) = ask(state, &seed, max_tokens)? else {
        return Ok(None);
    };
    let named = spec.members.len();
    let ids = held(state, spec.members, seed_id)?;
    if ids.len() < MIN_MEMBERS {
        tracing::info!(item = %seed_id, named, held = ids.len(), "AI suggestion dropped: too few titles of this library");
        return Ok(None);
    }
    let said = spec
        .reason
        .into_iter()
        .map(|(locale, text)| (locale, text.trim().to_string()))
        .filter(|(_, text)| !text.is_empty());
    let reasons = i18n::content_keyed(said);
    Ok(Some(Suggestion { reasons, ids }))
}

fn ask(state: &SharedState, seed: &TitleFull, max_tokens: u32) -> Result<Option<Spec>> {
    let llm = crate::infra::llm::from_settings(&state.settings);
    if !llm.available() || !llm.supports_tools() {
        return Ok(None);
    }
    let tools = CatalogTools::new(state.db.clone(), None);
    let reply = llm.run_tools(&ToolRun {
        system: &rules(),
        user: &about(seed),
        tools: &tools.defs(),
        toolbox: &tools,
        max_tokens,
        max_steps: MAX_TOOL_STEPS,
    })?;
    let spec = parse(&reply);
    if spec.is_none() {
        tracing::warn!(item = %seed.id, characters = reply.len(), "AI suggestion dropped: the reply holds no JSON to read");
    }
    Ok(spec)
}

// The model invents ids: one kept as said would be cached as an answer and show nothing.
fn held(state: &SharedState, members: Vec<String>, seed_id: &str) -> Result<Vec<String>> {
    let mut seen = std::collections::HashSet::new();
    let claimed: Vec<&str> = members
        .iter()
        .map(|member| member.trim())
        .filter(|member| !member.is_empty() && *member != seed_id && seen.insert(*member))
        .collect();
    let found = crate::db::entities_by_ids(&state.db, &claimed)?;
    Ok(found.iter().map(|entity| entity.id().to_string()).collect())
}

fn rules() -> String {
    let reason = text_shape();
    let codes = in_each_language(str::to_string);
    format!(
        "You are the resident film & TV concierge of a personal library. Given one title the viewer \
         is looking at, suggest OTHER titles from this library a fan of it would enjoy same director \
         or cast, kindred genre, era or mood. You have tools: list_genres, list_people, find_titles \
         (filter by genre / director / actor / year / rating) and get_title. Use find_titles to gather \
         candidates (try the seed's director, its lead actors, and its genres).\n\
         When done, reply with STRICT JSON only no prose, no markdown, no fences:\n\
         {{\"reason\":{reason},\"members\":[string]}}\n\
         - \"members\": 8-15 catalog **ids** returned by the tools (each title's \"id\" field), \
         excluding the seed; never invent ids.\n\
         - \"reason\" is an object keyed by language code ({codes}) provide every listed language, \
         ONE short clause each on what ties them to the seed."
    )
}

fn about(seed: &TitleFull) -> String {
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
        "Seed (id {}): \"{}\"{year}\n- genres: {}\n- director: {}\n- cast: {}\n- synopsis: {}\n\n\
         Suggest library titles a fan of this would enjoy. Return the JSON now.",
        seed.id,
        seed.title,
        or_dash(&seed.genres.join(", ")),
        or_dash(&seed.directors.join(", ")),
        or_dash(&seed.cast[..seed.cast.len().min(5)].join(", ")),
        or_dash(&overview),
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
    members: Vec<String>,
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
