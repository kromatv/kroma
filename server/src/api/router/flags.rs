//! What a feature its owner turned off does to its routes.

use axum::extract::{Request, State};
use axum::http::StatusCode;
use axum::middleware::{from_fn_with_state, Next};
use axum::response::Response;
use axum::Router;

use crate::api::error::lerr_for;
use crate::api::extract::{bearer_from_headers, session_user};
use crate::model::flags::Flag;
use crate::services::flags;
use crate::state::SharedState;

#[cfg(test)]
mod tests;

/// `routes`, not found by an account that does not have `flag`, as on a server
/// from before the feature: an app that knows nothing of flags leaves it out
/// too.
pub(super) fn behind(
    state: &SharedState,
    flag: Flag,
    routes: Router<SharedState>,
) -> Router<SharedState> {
    routes.route_layer(from_fn_with_state((state.clone(), flag), refuse_without))
}

async fn refuse_without(
    State((state, flag)): State<(SharedState, Flag)>,
    request: Request,
    next: Next,
) -> Result<Response, Response> {
    let user = match bearer_from_headers(request.headers()) {
        Some(token) => session_user(&state, token).await?,
        None => None,
    };
    match user {
        Some(user) if !flags::is_on(&state, flag, &user) => {
            Err(lerr_for(&user, StatusCode::NOT_FOUND, "admin.featureRefused"))
        }
        _ => Ok(next.run(request).await),
    }
}
