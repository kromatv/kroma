//! The `tv.kroma.indexer/engine` point this module answers, under the
//! instance `torznab`. Every call carries the endpoint it is for.

use kroma::{Ctx, Result, blocking};

use crate::indexer::engine::Provider;
use crate::indexer::{Caps, Endpoint, EngineSearchAsk, Release};

pub struct EnginePoint;

impl Provider for EnginePoint {
    async fn caps(&self, _ctx: Ctx, ask: Endpoint) -> Result<Caps> {
        blocking(move || Ok(crate::caps(&ask)?)).await
    }

    async fn search(&self, _ctx: Ctx, ask: EngineSearchAsk) -> Result<Vec<Release>> {
        blocking(move || Ok(crate::search(&ask.endpoint, &ask.query, &ask.caps)?)).await
    }
}

#[cfg(test)]
mod tests;
