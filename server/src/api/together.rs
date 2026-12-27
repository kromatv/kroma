//! `/api/together/*`: watching together (PLAY-87 to PLAY-161). Every route
//! here checks that the caller may see a room's title before it reaches the
//! room, and lets in only people who may see it too. A Kids session watches
//! together, without messages (PLAY-135), voices or faces (PLAY-155).

use axum::extract::DefaultBodyLimit;
use axum::routing::{get, post, put};
use axum::Router;

use crate::state::SharedState;

mod call;
mod caller;
mod members;
mod rooms;

const MAX_BODY_BYTES: usize = 16 * 1024;
const MAX_SIGNAL_BYTES: usize = 64 * 1024;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/together/people", get(rooms::people))
        .route("/together/rooms", get(rooms::rooms).post(rooms::start))
        .route("/together/rooms/{room_id}", get(rooms::room))
        .route("/together/rooms/{room_id}/join", post(rooms::join))
        .route("/together/rooms/{room_id}/invite", post(rooms::invite))
        .route("/together/rooms/{room_id}/link", post(rooms::link))
        .route("/together/rooms/{room_id}/seat", put(members::sit))
        .route("/together/rooms/{room_id}/leave", post(members::leave))
        .route("/together/rooms/{room_id}/decline", post(members::decline))
        .route("/together/rooms/{room_id}/commands", post(members::command))
        .route("/together/rooms/{room_id}/watch", post(members::watch))
        .route("/together/rooms/{room_id}/report", post(members::report))
        .route("/together/rooms/{room_id}/reactions", post(members::react))
        .route("/together/rooms/{room_id}/messages", post(members::message))
        .route("/together/rooms/{room_id}/call", put(call::part))
        .route("/together/rooms/{room_id}/call/speaking", post(call::speaking))
        .route(
            "/together/rooms/{room_id}/call/ice-servers",
            get(call::ice_servers),
        )
        .route(
            "/together/rooms/{room_id}/call/signals",
            post(call::signal).layer(DefaultBodyLimit::max(MAX_SIGNAL_BYTES)),
        )
        .layer(DefaultBodyLimit::max(MAX_BODY_BYTES))
}
