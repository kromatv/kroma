use std::collections::hash_map::RandomState;
use std::hash::BuildHasher;

use kroma::host::HostStorage as _;
use kroma::prelude::*;
use kroma::primitives::{now_ms, short_hash};
use kroma::Host;

use super::indexers::view_of;
use crate::admin::{definition_store, KIND_BUILTIN};

const KIND_TORZNAB: &str = "torznab";
use crate::db::{self, IndexerRow};
use crate::{IndexerView, SaveIndexerBody};

/// `kind: "builtin"` creates a native Cardigann indexer (needs
/// `definitionId`); `kind: "torznab"` or no kind an endpoint (needs `name` +
/// `url`); any other kind is an engine a module contributes, kept as that kind.
#[kroma::post("/indexers", requires = "settings.manage")]
pub async fn add_indexer(ctx: Ctx, body: SaveIndexerBody) -> Result<IndexerView> {
    let host = Host::from(ctx);
    let row = match body.kind.as_deref() {
        Some(KIND_BUILTIN) => builtin_row(&host, &body).await?,
        Some(kind) if kind != KIND_TORZNAB => engine_row(kind, &body)?,
        _ => torznab_row(&body)?,
    };
    let view = view_of(&row);
    kroma::blocking(move || Ok(db::insert_indexer(host.store(), &row)?)).await?;
    Ok(view)
}

fn engine_row(kind: &str, body: &SaveIndexerBody) -> Result<IndexerRow> {
    let name = trimmed(body.name.as_deref()).ok_or_else(|| Error::bad_request("name is required"))?;
    Ok(IndexerRow {
        id: new_indexer_id(&format!("{kind}:{name}")),
        name,
        url: String::new(),
        api_key: String::new(),
        kind: kind.to_string(),
        definition_id: None,
        settings: "{}".to_string(),
        ..fresh_row(body)
    })
}

fn torznab_row(body: &SaveIndexerBody) -> Result<IndexerRow> {
    let name = trimmed(body.name.as_deref()).unwrap_or_default();
    let url = trimmed(body.url.as_deref()).unwrap_or_default();
    if name.is_empty() || url.is_empty() {
        return Err(Error::bad_request("name and url are required"));
    }
    Ok(IndexerRow {
        id: new_indexer_id(&url),
        name,
        url,
        api_key: body.api_key.as_deref().unwrap_or_default().trim().to_string(),
        kind: "torznab".to_string(),
        definition_id: None,
        settings: "{}".to_string(),
        ..fresh_row(body)
    })
}

async fn builtin_row(host: &Host, body: &SaveIndexerBody) -> Result<IndexerRow> {
    let def_id = trimmed(body.definition_id.as_deref())
        .ok_or_else(|| Error::bad_request("definitionId is required for a built-in indexer"))?;
    let (host, loaded) = (host.clone(), def_id.clone());
    let def = kroma::blocking(move || {
        definition_store(&host)
            .load(&loaded)
            .map_err(|_| Error::bad_request("unknown definition (sync the catalog first)"))
    })
    .await?;
    let url = trimmed(body.url.as_deref())
        .or_else(|| def.links.first().cloned())
        .ok_or_else(|| Error::bad_request("definition has no site link; provide url"))?;
    let settings = body.settings.clone().unwrap_or_default();
    Ok(IndexerRow {
        id: new_indexer_id(&format!("{def_id}|{url}")),
        name: trimmed(body.name.as_deref()).unwrap_or_else(|| def.name.clone()),
        url,
        kind: KIND_BUILTIN.to_string(),
        definition_id: Some(def_id),
        settings: serde_json::to_string(&settings).unwrap_or_else(|_| "{}".to_string()),
        ..fresh_row(body)
    })
}

fn fresh_row(body: &SaveIndexerBody) -> IndexerRow {
    IndexerRow {
        id: String::new(),
        name: String::new(),
        url: String::new(),
        api_key: String::new(),
        categories: body.categories.clone().unwrap_or_else(default_cats),
        enabled: body.enabled.unwrap_or(true),
        priority: body.priority.unwrap_or(0),
        kind: String::new(),
        definition_id: None,
        settings: String::new(),
        last_ok_at: None,
        last_error: None,
        created_at: now_ms(),
    }
}

pub(super) fn trimmed(value: Option<&str>) -> Option<String> {
    value
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

fn new_indexer_id(seed: &str) -> String {
    let salt = RandomState::new().hash_one(now_ms());
    short_hash(&format!("indexer|{seed}|{salt:x}"))
}

fn default_cats() -> Vec<u32> {
    vec![2000, 5000]
}
