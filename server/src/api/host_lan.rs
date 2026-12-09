//! The `/_host/lan` callbacks: a module that declares `net.throughTelevision`
//! lists the televisions listening, all of them or one account's, and has one
//! make an HTTPS request on its own network. Each request is logged with the
//! module, the television, the method and the address, never the path or the
//! headers, where a device's credentials travel.

use std::sync::Arc;

use axum::extract::{DefaultBodyLimit, FromRequestParts, Query, State};
use axum::http::request::Parts;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use kroma_http::address::web_target;
use kroma_module_supervisor::Supervisor;
use kroma_module_wire::{LanFailure, PinnedRequest};
use serde::Deserialize;
use serde_json::json;

use crate::infra::events::ServerEvent;
use crate::services::lan_requests::{ANSWER_WITHIN, MAX_BODY};
use crate::state::SharedState;

const MAX_ASK: usize = MAX_BODY + 8 * 1024;

#[derive(Deserialize)]
struct Whose {
    account: Option<String>,
}

#[derive(Deserialize)]
struct Ask {
    television: String,
    request: PinnedRequest,
}

/// The `/_host/lan` routes. Merge into the `/api` router before the
/// `Extension(supervisor)` layer, which their caller check reads.
pub fn routes() -> Router<SharedState> {
    Router::new().route(
        "/_host/lan",
        get(televisions)
            .post(request)
            .layer(DefaultBodyLimit::max(MAX_ASK)),
    )
}

struct Declaring(String);

impl FromRequestParts<SharedState> for Declaring {
    type Rejection = Response;

    async fn from_request_parts(parts: &mut Parts, _: &SharedState) -> Result<Self, Response> {
        let supervisor = parts.extensions.get::<Arc<Supervisor>>().cloned();
        let module = supervisor
            .as_ref()
            .zip(bearer(&parts.headers))
            .and_then(|(supervisor, bearer)| supervisor.module_of_token(bearer))
            .ok_or_else(|| (StatusCode::UNAUTHORIZED, "bad host token").into_response())?;
        let declared = supervisor
            .and_then(|supervisor| supervisor.permissions_of(&module))
            .is_some_and(|permissions| permissions.net.through_television);
        if declared {
            Ok(Self(module))
        } else {
            Err(failure(LanFailure::Undeclared))
        }
    }
}

fn bearer(headers: &HeaderMap) -> Option<&str> {
    headers
        .get(axum::http::header::AUTHORIZATION)?
        .to_str()
        .ok()?
        .strip_prefix("Bearer ")
}

async fn televisions(
    State(state): State<SharedState>,
    _: Declaring,
    Query(whose): Query<Whose>,
) -> Json<serde_json::Value> {
    let lan = &state.sockets.lan;
    Json(match whose.account {
        Some(account) => json!({ "account": account, "televisions": lan.televisions_of(&account) }),
        None => json!({ "televisions": lan.televisions() }),
    })
}

async fn request(
    State(state): State<SharedState>,
    Declaring(module): Declaring,
    Json(Ask {
        television,
        request,
    }): Json<Ask>,
) -> Result<Response, Response> {
    let (connection, mut asked) = state
        .sockets
        .lan
        .ask(&television, &request)
        .map_err(failure)?;
    noted(&module, &television, &request);
    let sent = ServerEvent::LanRequest {
        request_id: asked.request_id().to_string(),
        module,
        request,
    };
    state.events.publish_to_socket(connection, sent);
    let reply = asked
        .answer(ANSWER_WITHIN)
        .await
        .unwrap_or(Err(LanFailure::Silent));
    reply
        .map(|answer| Json(answer).into_response())
        .map_err(failure)
}

fn noted(module: &str, television: &str, request: &PinnedRequest) {
    let to = web_target(&request.url)
        .map(|target| target.host)
        .unwrap_or_default();
    tracing::info!(
        module,
        television,
        method = %request.method,
        %to,
        "a television makes a request on its network for a module"
    );
}

fn failure(failure: LanFailure) -> Response {
    let status = match failure {
        LanFailure::Absent => StatusCode::NOT_FOUND,
        LanFailure::Busy => StatusCode::TOO_MANY_REQUESTS,
        LanFailure::Silent => StatusCode::GATEWAY_TIMEOUT,
        LanFailure::Refused => StatusCode::BAD_REQUEST,
        LanFailure::Undeclared => StatusCode::FORBIDDEN,
        LanFailure::OtherKey | LanFailure::Unreachable | LanFailure::Declined => {
            StatusCode::BAD_GATEWAY
        }
    };
    (status, Json(json!({ "failure": failure }))).into_response()
}
