use std::future::Future;
use std::marker::PhantomData;

use axum::body::Bytes;
use axum::extract::DefaultBodyLimit;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use serde::de::DeserializeOwned;

use super::{Contract, Encoding, Method};
use crate::{Ctx, Router};

/// The `/_port/<point>/<method>` routes answering `C`, one per method given an
/// answer. A method left out is not mounted, so it answers `404`.
pub struct Routes<C> {
    router: Router,
    contract: PhantomData<fn() -> C>,
}

impl<C: Contract> Default for Routes<C> {
    fn default() -> Self {
        Self::new()
    }
}

impl<C: Contract> Routes<C> {
    pub fn new() -> Self {
        Self {
            router: Router::new(),
            contract: PhantomData,
        }
    }

    /// Answers `M` with `handler`. The ask is read whatever its content type:
    /// an empty body is the default ask, an unreadable one a `422`, one over
    /// `M::ASK_BYTES` a `413`. The answer goes out in `M`'s envelope.
    pub fn answer<M, F, Fut>(self, handler: F) -> Self
    where
        M: Method<Contract = C>,
        F: Fn(Ctx, M::Ask) -> Fut + Clone + Send + Sync + 'static,
        Fut: Future<Output = crate::Result<M::Answer>> + Send + 'static,
    {
        let route =
            post(move |ctx: Ctx, body: Bytes| answered::<M, F, Fut>(handler.clone(), ctx, body))
                .layer(DefaultBodyLimit::max(M::ASK_BYTES));
        let path = format!("/_port/{}/{}", C::POINT, M::NAME);
        Self {
            router: self.router.route(&path, route),
            contract: PhantomData,
        }
    }

    pub fn into_router(self) -> Router {
        self.router
    }
}

async fn answered<M, F, Fut>(handler: F, ctx: Ctx, body: Bytes) -> Response
where
    M: Method,
    F: Fn(Ctx, M::Ask) -> Fut,
    Fut: Future<Output = crate::Result<M::Answer>>,
{
    match ask::<M::Ask>(&body) {
        Ok(ask) => <M::Envelope as Encoding<M::Answer>>::reply(handler(ctx, ask).await),
        Err(unreadable) => {
            (StatusCode::UNPROCESSABLE_ENTITY, unreadable.to_string()).into_response()
        }
    }
}

fn ask<A: DeserializeOwned + Default>(body: &[u8]) -> serde_json::Result<A> {
    if body.iter().all(u8::is_ascii_whitespace) {
        return Ok(A::default());
    }
    serde_json::from_slice(body)
}
