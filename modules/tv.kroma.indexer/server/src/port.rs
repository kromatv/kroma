//! The points this module answers: the indexer list, search, the
//! authenticated `.torrent` fetch, and the engine point as `builtin`.
//!
//! A consumer names an indexer by id and this module reads its own row, so an
//! indexer's URL, API key and settings never cross: what does is
//! [`IndexerRef`].

use kroma::host::HostStorage as _;
use kroma::{Ctx, Host, Result, Router};
use rusqlite::Connection;

use crate::contract::{self, Caps, DownloadTarget, Endpoint, EngineSearchAsk, FetchAsk, IdAsk};
use crate::contract::{IndexerRef, Release, ResolveAsk, ResultNote, SearchAsk, SearchOutcome};
use crate::db::IndexerRow;

const BUILTIN_IN_PROCESS: &str =
    "a builtin indexer runs its definition inside the indexer module, never through tv.kroma.indexer/engine";

impl From<&IndexerRow> for IndexerRef {
    fn from(row: &IndexerRow) -> Self {
        Self {
            id: row.id.clone(),
            name: row.name.clone(),
            kind: row.kind.clone(),
            priority: row.priority,
            enabled: row.enabled,
        }
    }
}

/// The `/_port` routes of the four points this module answers.
pub fn routes() -> Router {
    contract::db::provide(IndexerDb)
        .merge(contract::search::provide(IndexerSearch))
        .merge(contract::torrent_fetch::provide(TorrentFetch))
        .merge(contract::engine::provide(BuiltinEngine))
}

struct IndexerDb;

impl contract::db::Provider for IndexerDb {
    async fn list(&self, ctx: Ctx) -> Result<Vec<IndexerRef>> {
        refs(ctx, crate::db::list_indexers).await
    }

    async fn enabled(&self, ctx: Ctx) -> Result<Vec<IndexerRef>> {
        refs(ctx, crate::db::enabled_indexers).await
    }

    async fn get(&self, ctx: Ctx, ask: IdAsk) -> Result<Option<IndexerRef>> {
        on_host(ctx, move |host| {
            let row = crate::db::find_indexer(host.store(), &ask.id)?;
            Ok(row.as_ref().map(IndexerRef::from))
        })
        .await
    }

    async fn note_result(&self, ctx: Ctx, ask: ResultNote) -> Result<()> {
        on_host(ctx, move |host| {
            let error = ask.error.as_deref();
            crate::db::note_indexer_result(host.store(), &ask.id, ask.ok, error, ask.now_ms)
        })
        .await
    }
}

type Rows = fn(&Connection) -> rusqlite::Result<Vec<IndexerRow>>;

async fn refs(ctx: Ctx, rows: Rows) -> Result<Vec<IndexerRef>> {
    on_host(ctx, move |host| {
        let conn = host.store().get()?;
        Ok(rows(&conn)?.iter().map(IndexerRef::from).collect())
    })
    .await
}

struct IndexerSearch;

impl contract::search::Provider for IndexerSearch {
    async fn search(&self, ctx: Ctx, ask: SearchAsk) -> Result<SearchOutcome> {
        on_host(ctx, move |host| {
            let row = row_of(host, &ask.indexer_id)?;
            let chosen = match ask.categories.is_empty() {
                true => &row.categories,
                false => &ask.categories,
            };
            let Some(categories) = ask.query.narrow(chosen) else {
                return Ok(SearchOutcome::default());
            };
            crate::search::run(host, &row, &ask.query, &categories)
        })
        .await
    }

    async fn resolve_download(&self, ctx: Ctx, ask: ResolveAsk) -> Result<DownloadTarget> {
        on_host(ctx, move |host| {
            let row = row_of(host, &ask.indexer_id)?;
            let details_url = ask.details_url.as_deref();
            crate::search::resolve_download(host, &row, &ask.title, details_url, &ask.magnet_or_url)
        })
        .await
    }
}

struct TorrentFetch;

impl contract::torrent_fetch::Provider for TorrentFetch {
    async fn fetch(&self, ctx: Ctx, ask: FetchAsk) -> Result<Option<Vec<u8>>> {
        on_host(ctx, move |host| {
            crate::search::fetch_torrent(host, &ask.indexer_id, &ask.url)
        })
        .await
    }
}

struct BuiltinEngine;

impl contract::engine::Provider for BuiltinEngine {
    async fn caps(&self, _ctx: Ctx, _ask: Endpoint) -> Result<Caps> {
        Err(anyhow::anyhow!(BUILTIN_IN_PROCESS).into())
    }

    async fn search(&self, _ctx: Ctx, _ask: EngineSearchAsk) -> Result<Vec<Release>> {
        Err(anyhow::anyhow!(BUILTIN_IN_PROCESS).into())
    }
}

async fn on_host<T: Send + 'static>(
    ctx: Ctx,
    work: impl FnOnce(&Host) -> anyhow::Result<T> + Send + 'static,
) -> Result<T> {
    let host = Host::from(ctx);
    kroma::blocking(move || Ok(work(&host)?)).await
}

fn row_of(host: &Host, id: &str) -> anyhow::Result<IndexerRow> {
    crate::db::find_indexer(host.store(), id)?
        .ok_or_else(|| anyhow::anyhow!("no indexer with id {id}"))
}

#[cfg(test)]
mod tests;
