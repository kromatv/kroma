//! The route straight to this server across the household's network: the offer a
//! signed-in client asks for over its usual route, and the proof a candidate
//! route has to answer. See `docs/direct-connection.md`.

use std::net::{IpAddr, SocketAddr};

use axum::extract::{ConnectInfo, FromRequestParts, Query, State};
use axum::http::request::Parts;
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use serde::{Deserialize, Serialize};

use crate::api::error::json_error;
use crate::api::util::{client_ip, trusted, unseen_proxy};
use crate::services::direct::{Asker, PublicRoute, is_private_client};
use crate::state::SharedState;

/// Carried by every request that arrived on the HTTPS listener.
#[derive(Debug, Clone, Copy)]
pub struct OverHttps;

/// The proof a candidate route answers. Public: the client asks it before it
/// trusts the route with a bearer.
pub fn public_routes() -> Router<SharedState> {
    Router::new().route("/server/direct/proof", get(proof))
}

/// The offer. Gated by the session middleware in [`super`].
pub fn routes() -> Router<SharedState> {
    Router::new().route("/server/direct", get(offer))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Offer {
    instance_id: String,
    routes: Vec<String>,
    nonce: String,
    answer: String,
    same_network: bool,
}

#[derive(Deserialize)]
struct ProofQuery {
    #[serde(default)]
    nonce: String,
}

#[derive(Serialize)]
struct Proof {
    answer: String,
}

async fn offer(
    State(state): State<SharedState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Response {
    let proxies = &state.config.trusted_proxies;
    if trusted(addr.ip(), proxies) && forwarded_over_https(&headers) {
        if let Some(host) = headers.get(header::HOST).and_then(|v| v.to_str().ok()) {
            state.direct.origins().learn(host);
        }
    }
    let asker = Asker {
        bind: state.config.socket_addr().ip(),
        port: state.config.port,
        client: resolved_client(&headers, &addr, proxies),
    };
    let offer = state.direct.offer(&state.settings, asker).await;
    Json(Offer {
        instance_id: state.instance_id.clone(),
        routes: offer.routes,
        nonce: offer.challenge.nonce,
        answer: offer.challenge.answer,
        same_network: offer.same_network,
    })
    .into_response()
}

struct Prover {
    client: IpAddr,
    came_straight: bool,
}

// A relay elsewhere that forwards the nonce through the public route arrives
// from a public address, so only a request that crossed this machine's own
// network, or its HTTPS port while that is open to the internet, is told the
// answer.
impl FromRequestParts<SharedState> for Prover {
    type Rejection = <ConnectInfo<SocketAddr> as FromRequestParts<SharedState>>::Rejection;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &SharedState,
    ) -> Result<Self, Self::Rejection> {
        let ConnectInfo(addr) = ConnectInfo::from_request_parts(parts, state).await?;
        let proxies = &state.config.trusted_proxies;
        let client = resolved_client(&parts.headers, &addr, proxies);
        let over_https = parts.extensions.get::<OverHttps>().is_some();
        let admitted = is_private_client(client) || (over_https && open_to(state, addr.ip()));
        Ok(Self {
            client,
            came_straight: admitted && !unseen_proxy(&parts.headers, &addr, proxies),
        })
    }
}

async fn proof(
    State(state): State<SharedState>,
    prover: Prover,
    Query(query): Query<ProofQuery>,
) -> Response {
    if !state.direct.admit_proof(&prover.client.to_string()) {
        return StatusCode::TOO_MANY_REQUESTS.into_response();
    }
    let answer = prover
        .came_straight
        .then(|| state.direct.redeem(&query.nonce))
        .flatten();
    match answer {
        Some(answer) => Json(Proof { answer }).into_response(),
        None => json_error(StatusCode::NOT_FOUND, "no such challenge"),
    }
}

fn open_to(state: &SharedState, peer: IpAddr) -> bool {
    kroma_http::address::is_public(peer)
        && matches!(state.direct.public_route(), PublicRoute::Open { .. })
}

fn resolved_client(headers: &HeaderMap, addr: &SocketAddr, proxies: &[String]) -> IpAddr {
    client_ip(headers, addr, proxies)
        .parse()
        .unwrap_or(addr.ip())
}

fn forwarded_over_https(headers: &HeaderMap) -> bool {
    headers
        .get("x-forwarded-proto")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.split(',').next())
        .is_some_and(|proto| proto.trim().eq_ignore_ascii_case("https"))
}
