//! `GET /api/events`: a WebSocket streaming live [`ServerEvent`]s to a client
//! (scan progress, library/metadata updates), and carrying what a client sends
//! upward: a TV attaching itself as a cast receiver, a screen offering to
//! describe itself and answering when asked, and a television offering to make
//! a request on its own network and answering with what the device said.

mod cast;
mod connection;
mod lan;
mod message;
mod screen;
mod seat;

use std::net::SocketAddr;

use axum::extract::ws::WebSocketUpgrade;
use axum::extract::{ConnectInfo, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;

use crate::api::extract::session_user;
use crate::api::util::{client_ip, query};
use crate::db;
use crate::model::Permission;
use crate::services::playback::classify_network;
use crate::services::settings;
use crate::state::SharedState;

const SESSION_PROTO_PREFIX: &str = "kroma.session.";
const MAX_SOCKET_MESSAGE: usize = 2 << 20;

/// `GET /api/events` (WebSocket upgrade for the live event bus).
pub fn routes() -> Router<SharedState> {
    Router::new().route("/events", get(events))
}

/// A browser can't set request headers on a WS handshake, so the client passes
/// its session bearer as a WebSocket subprotocol (`kroma.session.<token>`).
/// Without it the bus would leak activity to anyone reaching the server, and
/// (being exempt from same-origin policy) be open to cross-site WS hijacking.
pub async fn events(
    State(state): State<SharedState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    ws: WebSocketUpgrade,
) -> Response {
    let Some(offered) = offered_protocol(&headers) else {
        return (StatusCode::UNAUTHORIZED, "authentication required").into_response();
    };
    let token = offered[SESSION_PROTO_PREFIX.len()..].to_string();
    let ip = client_ip(&headers, &addr, &state.config.trusted_proxies);
    let Some(who) = viewer(&state, token, ip).await else {
        return (StatusCode::UNAUTHORIZED, "invalid or expired session").into_response();
    };
    ws.protocols([offered])
        .max_message_size(MAX_SOCKET_MESSAGE)
        .max_frame_size(MAX_SOCKET_MESSAGE)
        .on_upgrade(move |socket| connection::pump(socket, state, who))
}

async fn viewer(state: &SharedState, token: String, ip: String) -> Option<Viewer> {
    let user = session_user(state, token.clone()).await.ok()??;
    let device = query(&state.db, move |pool| db::session_device_id(&pool, &token)).await;
    Some(Viewer {
        network: classify_network(&ip, &settings::local_networks(&state.settings)),
        can_cast: user.can(Permission::Playback),
        is_admin: user.is_any_admin(),
        id: user.id,
        username: user.username,
        avatar_url: user.avatar_url,
        device: device.ok().flatten(),
        ip,
    })
}

fn offered_protocol(headers: &HeaderMap) -> Option<String> {
    headers
        .get(axum::http::header::SEC_WEBSOCKET_PROTOCOL)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| {
            v.split(',')
                .map(str::trim)
                .find(|p| p.starts_with(SESSION_PROTO_PREFIX))
        })
        .map(str::to_string)
}

struct Viewer {
    id: String,
    username: String,
    avatar_url: Option<String>,
    network: String,
    ip: String,
    can_cast: bool,
    is_admin: bool,
    device: Option<String>,
}
