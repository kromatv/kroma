//! The admin routes' wire types: the configured indexers and the built-in
//! Cardigann definition catalog.

use serde::{Deserialize, Serialize};

/// One configured Torznab indexer, as listed to admins. The API key is
/// write-only (mirroring the remote-access token convention): clients only
/// learn whether one is set.
#[derive(Debug, Clone, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct IndexerView {
    pub id: String,
    pub name: String,
    pub url: String,
    pub has_api_key: bool,
    pub categories: Vec<u32>,
    pub enabled: bool,
    pub priority: i32,
    // `torznab` (external Jackett/Prowlarr) or `builtin` (native Cardigann).
    pub kind: String,
    // The Cardigann definition id (built-in indexers only).
    pub definition_id: Option<String>,
    // Names of the settings that currently have a value (secrets never leave
    // the server; the edit form re-renders the schema and blanks secrets).
    pub configured_settings: Vec<String>,
    pub last_ok_at: Option<i64>,
    pub last_error: Option<String>,
    pub created_at: i64,
}

/// `GET /indexers`.
#[derive(Debug, Clone, Serialize, kroma::Wire)]
pub struct IndexersView {
    pub indexers: Vec<IndexerView>,
}

/// `POST /indexers` / `PUT /indexers/:id` body. Omitted
/// fields keep their current value on update; an omitted `api_key` keeps the
/// stored secret.
#[derive(Debug, Clone, Default, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct SaveIndexerBody {
    pub name: Option<String>,
    pub url: Option<String>,
    pub api_key: Option<String>,
    pub categories: Option<Vec<u32>>,
    pub enabled: Option<bool>,
    pub priority: Option<i32>,
    // `builtin` to create a native-Cardigann indexer (default `torznab`).
    #[serde(default)]
    pub kind: Option<String>,
    // The Cardigann definition id (built-in create).
    #[serde(default)]
    pub definition_id: Option<String>,
    // Per-indexer settings (credentials + toggles). Merged into the stored
    // map on update; an omitted secret keeps its stored value.
    #[serde(default)]
    pub settings: Option<std::collections::HashMap<String, String>>,
}

/// One Cardigann definition in the admin's browse list.
#[derive(Debug, Clone, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct IndexerDefinitionView {
    pub id: String,
    pub name: String,
    // `public` | `private` | `semi-private`.
    pub kind: String,
    pub description: String,
    pub links: Vec<String>,
    // A BCP 47 tag (`fr-FR`), empty when the definition names none.
    pub language: String,
}

/// `GET /indexers/definitions`.
#[derive(Debug, Clone, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct IndexerDefinitionsView {
    pub definitions: Vec<IndexerDefinitionView>,
    pub synced: bool,
    pub synced_at: Option<i64>,
    pub failed_at: Option<i64>,
    pub failure: Option<String>,
}

/// One configurable setting of a definition, for rendering the add form.
#[derive(Debug, Clone, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct IndexerDefinitionSettingView {
    pub name: String,
    // `text` | `password` | `checkbox` | `select` | `info`.
    pub kind: String,
    pub label: String,
    pub default: Option<String>,
    pub options: Vec<SettingOption>,
}

/// One choice of a `select` setting: the value stored, and what the form shows.
#[derive(Debug, Clone, Serialize, kroma::Wire)]
pub struct SettingOption {
    pub value: String,
    pub label: String,
}

/// `GET /indexers/definitions/:id` - the schema needed to add it.
#[derive(Debug, Clone, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct IndexerDefinitionDetailView {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub description: String,
    pub links: Vec<String>,
    pub settings: Vec<IndexerDefinitionSettingView>,
}

/// `POST /indexers/:id/test` result (a `t=caps` round-trip).
#[derive(Debug, Clone, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct IndexerTestResult {
    pub ok: bool,
    pub latency_ms: u64,
    pub server_title: Option<String>,
    pub supports_tmdb: bool,
    pub error: Option<String>,
}
