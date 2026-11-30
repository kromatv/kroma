use std::sync::Arc;

use kroma::points::embedder::{self, Provider};
use kroma::points::{EmbedAsk, EmbedBatchAsk, EmbedderMeta};
use kroma::testing::StubHost;
use kroma::{Ctx, Error, Host, Result, Router};

pub struct Embedder;

impl Provider for Embedder {
    async fn embed(&self, _ctx: Ctx, ask: EmbedAsk) -> Result<Vec<f32>> {
        match ask.text.as_str() {
            "" => Err(Error::bad_request("embed.empty")),
            text => Ok(vec![1.0; text.len()]),
        }
    }

    async fn embed_batch(&self, _ctx: Ctx, ask: EmbedBatchAsk) -> Result<Vec<Vec<f32>>> {
        Ok(ask.texts.iter().map(|text| vec![1.0; text.len()]).collect())
    }

    async fn meta(&self, _ctx: Ctx) -> Result<EmbedderMeta> {
        Ok(EmbedderMeta {
            dim: 3,
            relevance_floor: Some(0.5),
        })
    }
}

pub fn stated(routes: Router) -> axum::Router {
    let host: Host = Arc::new(StubHost::new());
    routes.with_state(host)
}

pub async fn answering(point: &str, routes: Router) -> StubHost {
    let host = StubHost::new();
    let state: Host = Arc::new(host.clone());
    let resolve = kroma::testing::serve(routes, state).await;
    let (base, token) = resolve().expect("served routes resolve");
    host.with_point(point, None, &base, &token)
}

pub async fn embedder() -> StubHost {
    answering(embedder::POINT, embedder::provide(Embedder)).await
}
