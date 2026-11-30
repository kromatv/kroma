use std::time::Instant;

use kroma::host::HostStorage as _;
use kroma::prelude::*;
use kroma::Host;

use super::NOT_FOUND;
use crate::admin::{any_indexer_caps, builtin_session, invalidate_caps, KIND_BUILTIN};
use crate::db::{self, IndexerRow};
use crate::IndexerTestResult;

/// An engine endpoint: a live `t=caps` round-trip. A built-in indexer: its
/// caps derived from the definition, and its login or reachability checked.
#[kroma::post("/indexers/{id}/test", requires = "settings.manage")]
pub async fn test_indexer(ctx: Ctx, id: String) -> Result<IndexerTestResult> {
    invalidate_caps(&id);
    let host = Host::from(ctx);
    kroma::blocking(move || {
        let row = db::find_indexer(host.store(), &id)?.ok_or_else(|| Error::not_found(NOT_FOUND))?;
        Ok(probe(&host, &row))
    })
    .await
}

fn probe(host: &Host, row: &IndexerRow) -> IndexerTestResult {
    let started = Instant::now();
    let caps = any_indexer_caps(host, host.store(), row);
    let reachable = match row.kind == KIND_BUILTIN {
        true => builtin_session(host, host.store(), row)
            .and_then(|s| s.test())
            .map(|_| ()),
        false => caps.as_ref().map(|_| ()).map_err(|e| anyhow::anyhow!("{e:#}")),
    };
    let latency_ms = started.elapsed().as_millis() as u64;
    match (reachable, caps) {
        (Ok(()), Ok(caps)) => IndexerTestResult {
            ok: true,
            latency_ms,
            server_title: caps.server_title,
            supports_tmdb: caps.search_tmdb || caps.tv_search_tmdb,
            error: None,
        },
        (Err(e), _) | (_, Err(e)) => IndexerTestResult {
            ok: false,
            latency_ms,
            server_title: None,
            supports_tmdb: false,
            error: Some(format!("{e:#}")),
        },
    }
}
