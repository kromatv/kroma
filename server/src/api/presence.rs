//! The routes a person asks for while looking through KROMA, each telling the
//! engine someone browses.

use axum::Router;
use axum::extract::{Request, State};
use axum::middleware::{Next, from_fn_with_state};
use axum::response::Response;

use crate::services::jobs::now_ms;
use crate::state::SharedState;

pub(super) fn browsed(state: &SharedState, routes: Router<SharedState>) -> Router<SharedState> {
    routes.route_layer(from_fn_with_state(state.clone(), seen))
}

async fn seen(State(state): State<SharedState>, request: Request, next: Next) -> Response {
    state.presence.seen(now_ms());
    next.run(request).await
}
