//! The registry list: one pinned official catalog, the community catalog when
//! the operator turns it on, plus any the operator added.
//!
//! Official is always first and always wins an id clash, so a third-party
//! registry cannot shadow an official module with its own build. Everything a
//! registry offers is still gated at install time by the https + published
//! sha256 checks in [`super::install`] — a registry is a *list*, not a trust
//! grant.

use std::collections::HashSet;
use std::sync::Arc;

use kroma_module_supervisor::{Age, Supervisor};
use serde_json::{json, Value};

use super::catalog::{self, CatalogModule, Registries};
use kroma_engine::state::SharedState;

mod listed;
pub use listed::{considered, stored, Registry, StoredRegistry, OFFICIAL_NAME};

const COMMUNITY_SETTING: &str = "moduleCommunityRegistry";

/// One registry's fetch outcome. A failure is per-registry: the others still
/// produce a catalog, so one unreachable host cannot blank the Store.
pub struct Fetched {
    pub registry: Registry,
    pub modules: Vec<CatalogModule>,
    pub error: Option<String>,
    pub shadowed: Vec<String>,
    /// What this registry's descriptor offers a server's guided setup.
    pub setup: Vec<String>,
}

// `claimed` carries precedence across the walk: whoever inserts an id first
// keeps it.
fn merge_one(
    registry: Registry,
    mut modules: Vec<CatalogModule>,
    error: Option<String>,
    claimed: &mut HashSet<String>,
) -> Fetched {
    let official = registry.official;
    let mut shadowed = Vec::new();
    modules.retain_mut(|m| {
        m.official = official;
        m.registry.clone_from(&registry.url);
        if claimed.insert(m.id.clone()) {
            return true;
        }
        shadowed.push(m.id.clone());
        false
    });
    Fetched {
        registry,
        modules,
        error,
        shadowed,
        setup: Vec::new(),
    }
}

/// Fetch every registry and resolve id clashes in precedence order. Skipped rows
/// come back too, carrying their reason, so one pass produces both the merged
/// catalog and every row the editor shows.
///
/// Sequential: each fetch is bounded by the supervisor's catalog timeout, so this
/// costs a round trip per consulted registry rather than an unbounded stall.
pub async fn fetch_all(state: &SharedState, registries: Registries<'_>) -> Vec<Fetched> {
    let mut claimed: HashSet<String> = HashSet::new();
    let mut out = Vec::new();
    for registry in considered(
        catalog::registry_url(state),
        community_on(state),
        stored(state),
    ) {
        if registry.skipped.is_some() {
            out.push(Fetched {
                registry,
                modules: Vec::new(),
                error: None,
                shadowed: Vec::new(),
                setup: Vec::new(),
            });
            continue;
        }
        let read = catalog::fetch(registries, &registry.url, &registry.signing()).await;
        let (listing, error) = match read {
            Ok(listing) => (listing, None),
            Err(e) => (catalog::Listing::default(), Some(format!("{e:#}"))),
        };
        let mut fetched = merge_one(registry, listing.modules, error, &mut claimed);
        fetched.setup = listing.setup;
        out.push(fetched);
    }
    out
}

/// Reads again, behind an answer drawn from what was kept, every registry that
/// was read a while ago, and tells the open consoles when one of them changed.
pub fn read_again_behind(state: &SharedState, sup: &Arc<Supervisor>) {
    let (state, sup) = (state.clone(), sup.clone());
    tokio::spawn(async move {
        if sup.read_catalogs_again().await {
            state.events.publish_value(json!({ "type": "store.updated" }));
        }
    });
}

fn community_on(state: &SharedState) -> bool {
    state.settings.get_bool(COMMUNITY_SETTING)
}

/// The merged catalog for install and update resolution.
///
/// A failed OFFICIAL fetch is an error, not an empty list: official claims its
/// ids first, so treating an outage as "official offers nothing" would let a
/// third-party registry supply a first-party id — and auto-update would then
/// install it unattended. An extra registry failing is tolerated and logged.
pub async fn fetch_merged(
    state: &SharedState,
    sup: &Supervisor,
) -> anyhow::Result<Vec<CatalogModule>> {
    let fetched = fetch_all(state, Registries::new(sup, Age::Fresh)).await;
    for f in &fetched {
        let Some(error) = &f.error else { continue };
        if f.registry.official {
            anyhow::bail!("registry {} is unreachable: {error}", f.registry.url);
        }
        tracing::warn!(registry = %f.registry.url, %error, "module registry unreachable; skipped");
    }
    Ok(fetched.into_iter().flat_map(|f| f.modules).collect())
}

/// Every version of `id` the registry that offers it describes, newest first.
pub async fn versions(
    state: &SharedState,
    registries: Registries<'_>,
    id: &str,
) -> anyhow::Result<Vec<CatalogModule>> {
    let fetched = fetch_all(state, registries).await;
    let offering = fetched
        .iter()
        .find(|f| f.modules.iter().any(|m| m.id == id))
        .ok_or_else(|| anyhow::anyhow!("'{id}' is not in any registry"))?;
    versions_at(registries, &offering.registry, id).await
}

async fn versions_at(
    registries: Registries<'_>,
    registry: &Registry,
    id: &str,
) -> anyhow::Result<Vec<CatalogModule>> {
    let mut versions = catalog::every_version(registries, registry, id).await?;
    for m in &mut versions {
        m.official = registry.official;
        m.registry.clone_from(&registry.url);
    }
    Ok(versions)
}

/// One version of a module, by its name.
pub(super) struct At<'a> {
    pub id: &'a str,
    pub version: &'a str,
}

/// The module `at` names, from the registry that lists it.
pub(super) async fn version_of(
    state: &SharedState,
    sup: &Supervisor,
    At { id, version }: At<'_>,
) -> anyhow::Result<CatalogModule> {
    versions(state, Registries::new(sup, Age::Fresh), id)
        .await?
        .into_iter()
        .find(|m| m.version == version)
        .ok_or_else(|| anyhow::anyhow!("the registry no longer serves '{id}' {version}"))
}

/// What the official registry offers a server's guided setup, in its order: the
/// modules it serves itself and nothing else. An added registry offers nothing.
pub fn setup_offer(fetched: &[Fetched]) -> Vec<String> {
    let Some(official) = fetched.iter().find(|f| f.registry.official) else {
        return Vec::new();
    };
    official
        .setup
        .iter()
        .filter(|id| official.modules.iter().any(|m| &m.id == *id))
        .cloned()
        .collect()
}

/// Every registry row the admin editor shows, straight off the one pass that
/// fetched them — disabled and malformed entries included, each carrying the
/// reason it was skipped, so the editor can display and fix them.
pub fn status(fetched: &[Fetched]) -> Value {
    let rows: Vec<Value> = fetched
        .iter()
        .map(|f| {
            json!({
                "name": f.registry.name,
                "url": f.registry.url,
                "official": f.registry.official,
                "community": f.registry.community,
                "enabled": f.registry.enabled,
                "repository": catalog::is_repository(&f.registry.url),
                "signer": f.registry.signer,
                "skipped": f.registry.skipped,
                "error": f.error,
                "moduleCount": f.modules.len(),
                "shadowed": f.shadowed,
            })
        })
        .collect();
    Value::Array(rows)
}

#[cfg(test)]
mod tests;
