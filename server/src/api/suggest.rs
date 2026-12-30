//! `GET /api/items/:id/ai-suggest` the per-title AI suggestions rail. Cached per
//! item; a miss starts background LLM generation and returns `null`, and the
//! client re-fetches until the cached row appears. A row generated before the
//! reader's language was asked for is a miss too, once.

use std::collections::{HashMap, HashSet};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use axum::extract::{Path, State};
use axum::response::{IntoResponse, Response};
use axum::Json;

use crate::api::util::query;
use crate::api::visibility::{self, AuthViewer, Title, Viewer};
use crate::db;
use crate::i18n::{self, ReqLocale};
use crate::model::{Section, SectionItem};
use crate::services::llm;
use crate::state::SharedState;
use axum::routing::get;
use axum::Router;

pub fn routes() -> Router<SharedState> {
    Router::new().route("/items/{id}/ai-suggest", get(ai_suggest))
}

// Seeds currently generating: de-dupes the client's polling while the LLM runs.
fn in_flight() -> &'static Mutex<HashSet<String>> {
    static IN_FLIGHT: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    IN_FLIGHT.get_or_init(|| Mutex::new(HashSet::new()))
}

// Last hard-failure time per seed: without it, every poll after a failure would
// launch a fresh (possibly paid) generation instead of backing off.
fn cooldowns() -> &'static Mutex<HashMap<String, Instant>> {
    static COOLDOWNS: OnceLock<Mutex<HashMap<String, Instant>>> = OnceLock::new();
    COOLDOWNS.get_or_init(|| Mutex::new(HashMap::new()))
}

const RETRY_COOLDOWN: Duration = Duration::from_secs(60);

// Each generation parks a blocking thread for as long as the LLM takes, and the
// DB layer shares that pool: without a ceiling a client polling many seeds fills
// it and every query behind it waits.
const MAX_CONCURRENT_GENERATIONS: usize = 2;

// A free slot for `id`, or `false` when the same seed is already generating or
// every slot is taken. A caller past the ceiling answers `null` like any other
// poll, so the next poll takes the slot a finished generation freed.
fn reserve(in_flight: &mut HashSet<String>, id: &str) -> bool {
    in_flight.len() < MAX_CONCURRENT_GENERATIONS && in_flight.insert(id.to_string())
}

/// `null` means it is still generating and the client should keep polling; a
/// `Section`, even with empty `items`, is terminal. Without a configured LLM
/// nothing can generate, so a miss is terminal and empty.
pub async fn ai_suggest(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ReqLocale(locale): ReqLocale,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    if visibility::gate(&state, &viewer, Title::Subject(&id))
        .await
        .is_err()
    {
        return Ok(empty(locale));
    }
    let seed = id.clone();
    let reads = i18n::content_locale(locale);
    let asks = has_model(&state);
    let answer = match query(&state.db, move |pool| cached(&pool, &seed, asks)).await? {
        Cached::Ready(row, _) if !llm::covers(&row, reads) && regenerating(&state, &id, reads) => {
            generating()
        }
        Cached::Ready(row, items) => {
            let reason = i18n::pick(&row.reasons, locale).cloned();
            section(locale, reason, visible(&viewer, items))
        }
        Cached::Nothing => empty(locale),
        Cached::Pending => pending(state, id, reads),
    };
    Ok(answer)
}

fn has_model(state: &SharedState) -> bool {
    crate::infra::llm::from_settings(&state.settings).available()
}

fn cached(pool: &db::Pool, seed: &str, asks: bool) -> anyhow::Result<Cached> {
    let Some(row) = db::get_suggestion(pool, seed)? else {
        // `suggest_for` resolves its seed the same way, so a seed it would
        // not find is one whose generation can only cache an empty row
        // under whatever id the caller put in the path.
        let known = asks && db::get_title(pool, seed)?.is_some();
        return Ok(if known { Cached::Pending } else { Cached::Nothing });
    };
    let refs: Vec<&str> = row.item_ids.iter().map(String::as_str).collect();
    let items = db::entities_by_ids(pool, &refs)?;
    Ok(Cached::Ready(row, items))
}

fn visible(viewer: &Viewer, items: Vec<SectionItem>) -> Vec<SectionItem> {
    items
        .into_iter()
        .filter_map(|entry| visibility::keep_section_item(viewer, Some(entry)))
        .collect()
}

fn pending(state: SharedState, id: String, reads: &'static str) -> Response {
    spawn_generation(state, id, reads);
    generating()
}

fn generating() -> Response {
    Json::<Option<Section>>(None).into_response()
}

fn empty(locale: &str) -> Response {
    section(locale, None, Vec::new())
}

enum Cached {
    Ready(db::SuggestionRow, Vec<SectionItem>),
    Pending,
    Nothing,
}

fn section(locale: &str, reason: Option<String>, items: Vec<SectionItem>) -> Response {
    let title = i18n::t(locale, "content.aiSuggestions", &[]);
    Json(Some(Section::rail("ai:suggest", title, reason, items))).into_response()
}

// A cached row that was never asked for the reader's language is regenerated,
// unless that cannot be tried now: no model, or one that just failed. It is
// then served as it is, in the fallback text, rather than held back.
fn regenerating(state: &SharedState, id: &str, reads: &'static str) -> bool {
    if cooling_down(id) || !has_model(state) {
        return false;
    }
    spawn_generation(state.clone(), id.to_string(), reads);
    true
}

fn cooling_down(id: &str) -> bool {
    cooldowns()
        .lock()
        .unwrap()
        .get(id)
        .is_some_and(|t| t.elapsed() < RETRY_COOLDOWN)
}

fn spawn_generation(state: SharedState, id: String, reads: &'static str) {
    if cooling_down(&id) {
        return;
    }
    let Some(slot) = Slot::take(id) else {
        return;
    };
    tokio::task::spawn_blocking(move || generate(&state, &slot.0, reads));
}

// The place of one seed among those generating, given back when dropped: by a
// panic too, or by a runtime that stops before the generation has started.
struct Slot(String);

impl Slot {
    fn take(id: String) -> Option<Self> {
        let reserved = reserve(&mut in_flight().lock().unwrap(), &id);
        reserved.then(|| Self(id))
    }
}

impl Drop for Slot {
    fn drop(&mut self) {
        in_flight().lock().unwrap().remove(&self.0);
        if std::thread::panicking() {
            tracing::error!(item = %self.0, "AI suggestion generation panicked");
        }
    }
}

fn answered_meanwhile(state: &SharedState, id: &str, reads: &str) -> bool {
    matches!(db::get_suggestion(&state.db, id), Ok(Some(row)) if llm::covers(&row, reads))
}

fn generate(state: &SharedState, id: &str, reads: &str) {
    if answered_meanwhile(state, id, reads) {
        return;
    }
    // Floor the budget so the tool turns and the final JSON aren't truncated.
    let max_tokens = crate::services::settings::default_provider(&state.settings)
        .map(|p| p.max_tokens)
        .unwrap_or(900)
        .clamp(2048, 8192) as u32;
    // Nothing was cached, so a later view retries, but record the time so
    // polls back off to one attempt per RETRY_COOLDOWN.
    if let Err(e) = llm::regenerate(state, id, max_tokens, i18n::content_locales()) {
        cooldowns()
            .lock()
            .unwrap()
            .insert(id.to_string(), Instant::now());
        tracing::warn!(item = %id, error = %e, "AI suggestion generation failed");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::test_support::{seed_playable_item, store_settings, test_app};
    use serde_json::json;

    fn reasons(pairs: &[(&str, &str)]) -> HashMap<String, String> {
        pairs
            .iter()
            .map(|(k, v)| ((*k).to_string(), (*v).to_string()))
            .collect()
    }

    #[test]
    fn a_reason_falls_back_to_english_then_to_whatever_was_generated() {
        let read = |pairs: &[(&str, &str)]| i18n::pick(&reasons(pairs), "fr").cloned();

        assert_eq!(read(&[("fr", "parce que")]).as_deref(), Some("parce que"));
        assert_eq!(
            read(&[("en", "because"), ("de", "weil")]).as_deref(),
            Some("because")
        );
        assert_eq!(read(&[("de", "weil")]).as_deref(), Some("weil"));
        assert_eq!(read(&[]), None);
    }

    #[test]
    fn a_seed_that_just_failed_waits_a_minute() {
        let failed = |id: &str, ago: Duration| {
            let at = Instant::now().checked_sub(ago).unwrap();
            cooldowns().lock().unwrap().insert(id.to_string(), at);
            cooling_down(id)
        };

        assert!(failed("failed-now", Duration::ZERO));
        assert!(!failed("failed-before", RETRY_COOLDOWN));
        assert!(!cooling_down("never-failed"));
    }

    #[test]
    fn a_seed_that_just_failed_is_not_generated_again() {
        let t = test_app();
        let (id, failed) = ("failed-and-polled", Instant::now());
        cooldowns().lock().unwrap().insert(id.into(), failed);

        spawn_generation(t.state.clone(), id.into(), "en");

        assert!(!in_flight().lock().unwrap().contains(id));
    }

    #[test]
    fn a_seed_answered_while_a_poll_was_on_its_way_is_not_asked_about_again() {
        let t = test_app();
        let settings = [
            ("llmEnabled", json!(true)),
            ("llmProvider", json!("openai")),
            ("llmBaseUrl", json!("http://127.0.0.1:9")),
            ("llmModel", json!("test-model")),
            ("llmApiKey", json!("test-key")),
        ];
        store_settings(&t, &settings);
        let id = seed_playable_item(&t.state, "Polled Late", b"not really a film");
        db::set_suggestion(&t.state.db, &id, &["m1".into()], &reasons(&[]), &["en"]).unwrap();

        generate(&t.state, &id, "en");
        let asked_in_english = cooling_down(&id);
        generate(&t.state, &id, "fr");

        assert!(!asked_in_english);
        assert!(cooling_down(&id));
    }

    #[test]
    fn a_generation_that_panics_gives_its_slot_back() {
        let id = "panicking";
        in_flight().lock().unwrap().insert(id.into());
        let slot = Slot(id.into());

        let outcome = std::panic::catch_unwind(move || {
            let _held = slot;
            panic!("a generation that breaks");
        });

        assert!(outcome.is_err());
        assert!(!in_flight().lock().unwrap().contains(id));
    }

    #[test]
    fn a_generation_whose_server_stops_before_it_starts_gives_its_slot_back() {
        let t = test_app();
        let id = "never-started";
        let runtime = tokio::runtime::Runtime::new().unwrap();
        let stopped = runtime.handle().clone();
        drop(runtime);
        let _entered = stopped.enter();

        spawn_generation(t.state.clone(), id.into(), "en");

        assert!(!in_flight().lock().unwrap().contains(id));
    }

    #[test]
    fn a_seed_already_generating_is_not_started_a_second_time() {
        let mut in_flight = HashSet::new();

        assert!(reserve(&mut in_flight, "the-matrix"));
        assert!(!reserve(&mut in_flight, "the-matrix"));
    }

    #[test]
    fn a_seed_past_the_concurrency_ceiling_waits_for_a_slot_to_free() {
        let mut in_flight: HashSet<String> = (0..MAX_CONCURRENT_GENERATIONS)
            .map(|n| format!("seed{n}"))
            .collect();

        assert!(!reserve(&mut in_flight, "one-too-many"));

        in_flight.remove("seed0");
        assert!(reserve(&mut in_flight, "one-too-many"));
    }
}
