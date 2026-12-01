//! Acquisition orchestration: the quality profile from settings and the search
//! DISPATCH (interactive via [`search`]; the automatic wanted-list pass in
//! [`auto`]), plus grab + import. Its own module so disabling it gates the whole
//! search / grab / auto feature.

#![allow(clippy::result_large_err)]

#[cfg(target_family = "wasm")]
extern crate kroma_sqlite_guest as rusqlite;

pub mod auto;
pub mod dtos;
pub mod failures;
mod http;
pub mod import;
mod jobs;
mod lease;
pub mod on_demand;
pub mod peers;
pub mod points;
pub mod release_flags;
pub mod routes;
pub mod rss;
pub mod rules;
pub mod search;
mod serve;
pub mod titles;
pub mod upgrades;
mod wire;

pub use dtos::*;

use kroma::host::HostStorage;
use kroma::prelude::*;
use kroma::primitives::now_ms;
use points::indexer::IndexerRef;

/// Run one query against one indexer, whatever its kind, returning normalized
/// releases.
pub fn search_indexer<S: HostStorage>(
    state: &S,
    indexer: &IndexerRef,
    query: &points::indexer::Query,
) -> anyhow::Result<Vec<points::indexer::Release>> {
    let outcome = peers::indexers::search(state, &indexer.id, query)?;
    releases_of(state, indexer, outcome)
}

/// What one indexer's answer comes to, noted against it for the admin.
pub(crate) fn releases_of<S: HostStorage>(
    state: &S,
    indexer: &IndexerRef,
    outcome: points::indexer::SearchOutcome,
) -> anyhow::Result<Vec<points::indexer::Release>> {
    // A partial per-path error alongside real results must not flag the indexer
    // as broken.
    let ok = !outcome.releases.is_empty() || outcome.errors.is_empty();
    let note = points::indexer::ResultNote {
        id: indexer.id.clone(),
        ok,
        error: if ok { None } else { outcome.errors.first().cloned() },
        now_ms: now_ms(),
    };
    let _ = peers::indexers::note_result(state, &note);
    if outcome.releases.is_empty() && !outcome.errors.is_empty() {
        anyhow::bail!("{}", outcome.errors.join("; "));
    }
    Ok(outcome.releases)
}

/// Resolve the grabbable target (magnet / .torrent URL) for a built-in release,
/// following the definition's `download` block if the search row carried no
/// direct link.
pub fn resolve_builtin_download<S: HostStorage>(
    state: &S,
    indexer_id: &str,
    title: &str,
    details_url: Option<&str>,
    magnet_or_url: &str,
) -> anyhow::Result<String> {
    let ask = points::indexer::ResolveAsk {
        indexer_id: indexer_id.to_owned(),
        title: title.to_owned(),
        details_url: details_url.map(str::to_owned),
        magnet_or_url: magnet_or_url.to_owned(),
    };
    Ok(peers::indexers::resolve_download(state, &ask)?.link())
}

/// The Acquisition module: the search / analyze / add admin routes, the
/// `acquisition` point, and the search / import / match jobs.
pub struct AcquisitionModule;

impl Module for AcquisitionModule {
    fn routes(&self) -> Routes {
        routes::routes()
            .merge(on_demand::routes())
            .merge(rules::routes::routes())
            .merge(titles::routes())
    }

    fn points(&self) -> Router {
        serve::points()
    }

    fn jobs(&self) -> Jobs {
        jobs::jobs()
    }

    fn migrations(&self) -> &'static str {
        rules::schema::MIGRATIONS
    }

    fn steps(&self) -> &'static [kroma::db::Step] {
        rules::schema::STEPS
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_rules_editor_writes_require_the_settings_permission_by_name() {
        let table = AcquisitionModule.routes().api().unwrap();

        let settings: Vec<&str> = table
            .routes
            .iter()
            .filter(|r| r.requires.as_deref() == Some("settings.manage"))
            .map(|r| r.name.as_str())
            .collect();

        assert_eq!(
            settings,
            [
                "save_profile",
                "delete_profile",
                "make_default",
                "save_format",
                "delete_format",
                "save_sizes"
            ]
        );
        assert_eq!(table.routes.len(), 15);
    }
}
