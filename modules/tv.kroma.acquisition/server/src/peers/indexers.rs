//! The `tv.kroma.indexer/db` and `/search` points this module calls: which
//! indexers to sweep, the search itself, and resolving a chosen release's link.
//!
//! An indexer is named by ID. Its base URL, API key and settings JSON belong to
//! the module that keeps them and never reach this one, which is why
//! [`IndexerRef`] is five fields rather than thirteen.

use kroma::host::{pinned_resolver, HostCtx};
use kroma::http::{Loopback, Response};
use kroma::point::Unanswered;

use crate::points::indexer::{
    db, search, DownloadTarget, IdAsk, IndexerRef, Query, ResolveAsk, ResultNote, SearchAsk,
    SearchOutcome,
};

/// The `kind` of a Cardigann-definition indexer. A grab from one needs the
/// provider's authenticated fetch rather than a plain HTTP GET.
pub const KIND_BUILTIN: &str = "builtin";

impl DownloadTarget {
    /// The link either variant carries, which is all a grab needs.
    pub fn link(self) -> String {
        match self {
            DownloadTarget::Magnet(m) => m,
            DownloadTarget::TorrentUrl(u) => u,
        }
    }
}

/// Every configured indexer, enabled or not.
pub fn list(host: &dyn HostCtx) -> Result<Vec<IndexerRef>, Unanswered> {
    db::Peer::one(host)?.list()
}

/// The indexers a sweep should ask.
pub fn enabled(host: &dyn HostCtx) -> Result<Vec<IndexerRef>, Unanswered> {
    db::Peer::one(host)?.enabled()
}

/// One indexer, or `None` when nothing has that id (a row can outlive a release
/// that names it).
pub fn get(host: &dyn HostCtx, id: &str) -> Result<Option<IndexerRef>, Unanswered> {
    db::Peer::one(host)?.get(&IdAsk { id: id.to_owned() })
}

/// Record how an indexer answered, so the admin sees which one stopped working.
pub fn note_result(host: &dyn HostCtx, note: &ResultNote) -> Result<(), Unanswered> {
    db::Peer::one(host)?.note_result(note)
}

/// Search one indexer. Its own configured categories are used, which is what the
/// caller wants in every case here.
pub fn search(
    host: &dyn HostCtx,
    indexer_id: &str,
    query: &Query,
) -> Result<SearchOutcome, Unanswered> {
    search::Peer::one(host)?.search(&ask(indexer_id, query))
}

/// [`search`], each `(indexer_id, query)` at once and none waiting on another.
/// One answer per ask, in the same order.
pub fn search_all(host: &dyn HostCtx, asks: &[(&str, &Query)]) -> Vec<anyhow::Result<SearchOutcome>> {
    let endpoint = pinned_resolver(host, search::POINT, None).and_then(|resolve| resolve());
    let Some((base, token)) = endpoint else {
        let reason = Unanswered::Absent {
            point: search::POINT,
        };
        return asks.iter().map(|_| Err(reason.clone().into())).collect();
    };
    let url = format!("{base}/_port/{}/search", search::POINT);
    let calls: Vec<(String, serde_json::Value)> = asks
        .iter()
        .map(|(indexer_id, query)| (url.clone(), body(indexer_id, query)))
        .collect();
    Loopback::new()
        .header("authorization", format!("Bearer {token}"))
        .post_json_all(&calls)
        .into_iter()
        .map(read_outcome)
        .collect()
}

fn ask(indexer_id: &str, query: &Query) -> SearchAsk {
    SearchAsk {
        indexer_id: indexer_id.to_owned(),
        query: query.clone(),
        ..SearchAsk::default()
    }
}

fn body(indexer_id: &str, query: &Query) -> serde_json::Value {
    serde_json::to_value(ask(indexer_id, query)).unwrap_or_default()
}

fn read_outcome(answer: anyhow::Result<Response>) -> anyhow::Result<SearchOutcome> {
    let out: Result<SearchOutcome, String> = answer?.ensure_ok()?.json()?;
    out.map_err(|e| anyhow::anyhow!(e))
}

/// Turn a chosen release into the link to hand a download engine.
pub fn resolve_download(host: &dyn HostCtx, ask: &ResolveAsk) -> Result<DownloadTarget, Unanswered> {
    search::Peer::one(host)?.resolve_download(ask)
}

#[cfg(test)]
mod tests;
