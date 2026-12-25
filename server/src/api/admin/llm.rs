//! LLM admin API (`/api/admin/llm*`) backing the dedicated IA / Intelligence
//! page: read the current config (key masked), list the models an endpoint
//! advertises, and probe a connection. The list/test handlers accept the values
//! the admin is *currently editing* (falling back to saved settings for any
//! omitted/blank field, notably the API key), so "Load models" / "Test" work
//! before the form is saved.

use axum::extract::State;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::json;

use crate::api::dto::{LlmAdminConfig, LlmProviderView};
use crate::api::permission::{AnyAdmin, SettingsManager};
use crate::api::util::free_ids;
use crate::services::settings::{self, LlmProvider, Settings};
use crate::state::SharedState;
use axum::routing::{get, post};
use axum::Router;

/// LLM provider config + connectivity tests. Paths are relative to the `/api/admin` nest.
pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/llm", get(get_llm).put(save_llm))
        .route("/llm/models", post(llm_models))
        .route("/llm/test", post(test_llm))
}

/// `GET /api/admin/llm` → the configured providers + default id (keys never
/// returned, only `hasApiKey` per provider).
pub async fn get_llm(State(state): State<SharedState>, _: AnyAdmin) -> Result<Response, Response> {
    let s = &state.settings;
    let default_id = settings::default_provider(s)
        .map(|p| p.id)
        .unwrap_or_default();
    let providers = settings::llm_providers(s)
        .into_iter()
        .map(view_of)
        .collect();
    Ok(Json(LlmAdminConfig {
        enabled: s.get_bool("llmEnabled"),
        default_id,
        providers,
    })
    .into_response())
}

fn view_of(p: LlmProvider) -> LlmProviderView {
    LlmProviderView {
        has_api_key: !p.api_key.trim().is_empty(),
        id: p.id,
        name: p.name,
        provider: p.provider,
        base_url: p.base_url,
        model: p.model,
        spare_model: p.spare_model,
        temperature: p.temperature,
        max_tokens: p.max_tokens,
        reasoning: p.reasoning,
    }
}

/// Save body the full provider set + global enable + default provider index. A
/// provider's `apiKey` is optional: omit/blank to keep the stored secret (see
/// `set_llm`). The default is identified by **index** (not id), because new
/// providers carry no id yet the server assigns one on save.
#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct LlmSaveBody {
    pub enabled: bool,
    pub default_index: usize,
    pub providers: Vec<LlmProviderInput>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct LlmProviderInput {
    pub id: String,
    pub name: String,
    pub provider: String,
    pub base_url: String,
    pub model: String,
    pub spare_model: String,
    // Blank/omitted → keep the previously stored key for this provider id.
    pub api_key: Option<String>,
    pub temperature: f32,
    pub max_tokens: i64,
    pub reasoning: bool,
}

impl LlmProviderInput {
    fn into_provider(self, id: String) -> LlmProvider {
        LlmProvider {
            id,
            name: self.name,
            provider: typed(Some(self.provider)).unwrap_or_else(|| "openai".into()),
            base_url: self.base_url,
            model: self.model,
            spare_model: self.spare_model,
            api_key: self.api_key.unwrap_or_default(),
            temperature: self.temperature,
            max_tokens: self.max_tokens,
            reasoning: self.reasoning,
        }
    }
}

/// `PUT /api/admin/llm` → persist the provider list, default selection and the
/// global enable flag. Dedicated (not the generic settings PUT) so blank API
/// keys can be merged with the stored secrets instead of wiping them.
pub async fn save_llm(
    State(state): State<SharedState>,
    _: SettingsManager,
    Json(body): Json<LlmSaveBody>,
) -> Result<Response, Response> {
    // A new provider comes with no id and takes the lowest one free. Its place in
    // the list would do until one is removed, then two would share a stored key.
    let mut free = free_ids(body.providers.iter().map(|p| p.id.clone()).collect());
    let providers: Vec<LlmProvider> = body
        .providers
        .into_iter()
        .filter_map(|input| {
            let id = typed(Some(input.id.clone())).or_else(|| free.next())?;
            Some(input.into_provider(id))
        })
        .collect();
    let default_id = providers
        .get(body.default_index)
        .map(|p| p.id.clone())
        .unwrap_or_default();
    settings::set_llm(
        &state.settings,
        &state.db,
        body.enabled,
        providers,
        &default_id,
    );
    Ok(StatusCode::NO_CONTENT.into_response())
}

/// Probe body the in-progress form values, plus the provider `id` being edited
/// so a blank field (notably the masked API key) can fall back to *that* saved
/// provider's stored value rather than the legacy flat keys.
#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ProbeBody {
    pub id: Option<String>,
    pub provider: Option<String>,
    pub base_url: Option<String>,
    pub model: Option<String>,
    pub api_key: Option<String>,
}

fn typed(field: Option<String>) -> Option<String> {
    field.filter(|value| !value.trim().is_empty())
}

// A field left blank keeps what is saved for the provider the form edits, or for
// the default one. The saved key never leaves the server, so a form cannot hold it.
fn resolved(settings: &Settings, form: ProbeBody) -> (String, String, String, String) {
    let (provider, base_url, model, api_key) = settings::llm_providers(settings)
        .into_iter()
        .find(|p| form.id.as_ref() == Some(&p.id))
        .or_else(|| settings::default_provider(settings))
        .map(|p| (p.provider, p.base_url, p.model, p.api_key))
        .unwrap_or_default();
    (
        typed(form.provider).unwrap_or(provider),
        // An address typed empty is meant: a hosted service has one of its own.
        form.base_url.unwrap_or(base_url),
        typed(form.model).unwrap_or(model),
        typed(form.api_key).unwrap_or(api_key),
    )
}

/// `POST /api/admin/llm/models` → `{ models: string[] }` advertised by the
/// endpoint (or `{ models: [], error }` so the UI can show why it failed).
pub async fn llm_models(
    State(state): State<SharedState>,
    _: SettingsManager,
    Json(body): Json<ProbeBody>,
) -> Result<Response, Response> {
    let (provider, base_url, _, api_key) = resolved(&state.settings, body);
    let result = tokio::task::spawn_blocking(move || {
        crate::infra::llm::list_models(&provider, &base_url, &api_key)
    })
    .await
    .unwrap_or_else(|_| Err(anyhow::anyhow!("probe task failed")));
    match result {
        Ok(models) => Ok(Json(json!({ "models": models })).into_response()),
        Err(e) => Ok(Json(json!({ "models": [], "error": format!("{e:#}") })).into_response()),
    }
}

/// `POST /api/admin/llm/test` → `{ ok, message }`, probing a trivial completion.
pub async fn test_llm(
    State(state): State<SharedState>,
    _: SettingsManager,
    Json(body): Json<ProbeBody>,
) -> Result<Response, Response> {
    let (provider, base_url, model, api_key) = resolved(&state.settings, body);
    let (ok, message) = tokio::task::spawn_blocking(move || {
        match crate::infra::llm::build_http(&provider, &base_url, &model, &api_key, 0.7, false) {
            None => (false, "not configured set a base URL and model".to_string()),
            Some(llm) => match llm.complete(
                "You are a connectivity check. Reply with exactly: OK",
                "ping",
                16,
            ) {
                Ok(reply) => (true, format!("{} → {}", llm.describe(), reply.trim())),
                Err(e) => (false, format!("{e:#}")),
            },
        }
    })
    .await
    .unwrap_or((false, "probe task failed".to_string()));
    Ok(Json(json!({ "ok": ok, "message": message })).into_response())
}
