use std::collections::HashMap;

use kroma::host::HostStorage as _;
use kroma::prelude::*;
use kroma::Host;

use super::NOT_FOUND;
use crate::admin::{fetch_catalog_if_empty, invalidate_caps};
use crate::db::{self, IndexerRow};
use crate::{IndexerView, IndexersView};

fn configured_settings(row: &IndexerRow) -> Vec<String> {
    let map: HashMap<String, String> = serde_json::from_str(&row.settings).unwrap_or_default();
    let mut names: Vec<String> = map
        .into_iter()
        .filter(|(_, v)| !v.is_empty())
        .map(|(k, _)| k)
        .collect();
    names.sort();
    names
}

pub(super) fn view_of(row: &IndexerRow) -> IndexerView {
    IndexerView {
        id: row.id.clone(),
        name: row.name.clone(),
        url: row.url.clone(),
        has_api_key: !row.api_key.is_empty(),
        categories: row.categories.clone(),
        enabled: row.enabled,
        priority: row.priority,
        kind: row.kind.clone(),
        definition_id: row.definition_id.clone(),
        configured_settings: configured_settings(row),
        last_ok_at: row.last_ok_at,
        last_error: row.last_error.clone(),
        created_at: row.created_at,
    }
}

#[kroma::get("/indexers", requires = "settings.manage")]
pub async fn indexers(ctx: Ctx) -> Result<IndexersView> {
    let host = Host::from(ctx);
    fetch_catalog_if_empty(&host);
    kroma::blocking(move || listed(&host)).await
}

/// Answers the indexers left.
#[kroma::delete("/indexers/{id}", requires = "settings.manage")]
pub async fn remove_indexer(ctx: Ctx, id: String) -> Result<IndexersView> {
    let host = Host::from(ctx);
    let removed = id.clone();
    let left = kroma::blocking(move || match db::delete_indexer(host.store(), &removed)? {
        true => listed(&host).map(Some),
        false => Ok(None),
    })
    .await?
    .ok_or_else(|| Error::not_found(NOT_FOUND))?;
    invalidate_caps(&id);
    Ok(left)
}

fn listed(host: &Host) -> Result<IndexersView> {
    let conn = host.store().get()?;
    let indexers = db::list_indexers(&conn)?.iter().map(view_of).collect();
    Ok(IndexersView { indexers })
}
