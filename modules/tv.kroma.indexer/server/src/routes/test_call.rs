use std::time::Instant;

use kroma::host::HostStorage as _;
use kroma::prelude::*;
use kroma::Host;

use super::NOT_FOUND;
use crate::admin::{any_indexer_caps, builtin_session, invalidate_caps, KIND_BUILTIN};
use crate::db::{self, IndexerRow};
use crate::{Caps, IndexerTestResult};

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
    let answer = capabilities(host, row);
    IndexerTestResult {
        ok: answer.is_ok(),
        latency_ms: started.elapsed().as_millis() as u64,
        supports_tmdb: answer
            .as_ref()
            .is_ok_and(|caps| caps.search_tmdb || caps.tv_search_tmdb),
        error: answer.as_ref().err().map(|e| format!("{e:#}")),
        server_title: answer.ok().and_then(|caps| caps.server_title),
    }
}

fn capabilities(host: &Host, row: &IndexerRow) -> anyhow::Result<Caps> {
    if row.kind == KIND_BUILTIN {
        builtin_session(host, host.store(), row)?.test()?;
    }
    any_indexer_caps(host, host.store(), row)
}
