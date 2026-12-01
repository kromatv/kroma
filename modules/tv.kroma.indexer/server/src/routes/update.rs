use std::collections::{HashMap, HashSet};

use kroma::host::HostStorage as _;
use kroma::prelude::*;
use kroma::Host;

use super::create::trimmed;
use super::indexers::view_of;
use super::NOT_FOUND;
use crate::admin::{definition_store, invalidate_caps};
use crate::db::{self, IndexerRow};
use crate::{IndexerView, SaveIndexerBody};

/// A partial update: an omitted field keeps its value. A built-in row's
/// `settings` merge into the stored ones, and an empty password keeps its
/// value.
#[kroma::put("/indexers/{id}", requires = "settings.manage")]
pub async fn update_indexer(ctx: Ctx, id: String, body: SaveIndexerBody) -> Result<IndexerView> {
    let host = Host::from(ctx);
    let edited = id.clone();
    let row = kroma::blocking(move || Ok(edit(&host, &edited, &body)?))
        .await?
        .ok_or_else(|| Error::not_found(NOT_FOUND))?;
    invalidate_caps(&id);
    Ok(view_of(&row))
}

fn edit(host: &Host, id: &str, body: &SaveIndexerBody) -> anyhow::Result<Option<IndexerRow>> {
    let Some(row) = db::find_indexer(host.store(), id)? else {
        return Ok(None);
    };
    let settings = match &body.settings {
        Some(incoming) => Some(merged_settings(host, &row, incoming)?),
        None => None,
    };
    db::update_indexer(
        host.store(),
        id,
        trimmed(body.name.as_deref()).as_deref(),
        trimmed(body.url.as_deref()).as_deref(),
        trimmed(body.api_key.as_deref()).as_deref(),
        body.categories.as_deref(),
        body.enabled,
        body.priority,
        settings.as_deref(),
    )?;
    db::find_indexer(host.store(), id)
}

fn merged_settings(
    host: &Host,
    row: &IndexerRow,
    incoming: &HashMap<String, String>,
) -> anyhow::Result<String> {
    let mut current: HashMap<String, String> =
        serde_json::from_str(&row.settings).unwrap_or_default();
    let secret = secret_settings(host, row);
    for (k, v) in incoming {
        if v.is_empty() && secret.contains(k) {
            continue;
        }
        current.insert(k.clone(), v.clone());
    }
    Ok(serde_json::to_string(&current)?)
}

fn secret_settings(host: &Host, row: &IndexerRow) -> HashSet<String> {
    row.definition_id
        .as_deref()
        .and_then(|d| definition_store(host).load(d).ok())
        .map(|def| {
            def.settings
                .iter()
                .filter(|s| s.kind == "password")
                .map(|s| s.name.clone())
                .collect()
        })
        .unwrap_or_default()
}
