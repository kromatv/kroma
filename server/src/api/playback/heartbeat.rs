//! The live-session heartbeats that feed the admin dashboard.

use std::net::SocketAddr;

use axum::extract::{ConnectInfo, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;

use crate::api::extract::AuthUser;
use crate::api::util::{client_ip, query};
use crate::api::visibility::{self, AuthViewer, Title, Viewer};
use crate::db;
use crate::infra::events::ServerEvent;
use crate::model::MediaItem;
use crate::services::playback::{self, Beat, Ping};
use crate::services::settings;
use crate::state::SharedState;

use super::viewing;

/// A heartbeat is a few hundred bytes; this bounds one before it is parsed.
pub const MAX_BEAT_BYTES: usize = 16 * 1024;

#[derive(Debug, Deserialize)]
pub struct PingBody {
    #[serde(rename = "sessionId")]
    pub session_id: String,
    #[serde(rename = "itemId")]
    pub item_id: String,
    #[serde(rename = "positionMs")]
    pub position_ms: i64,
    #[serde(rename = "durationMs", default)]
    pub duration_ms: Option<i64>,
    #[serde(default = "default_state")]
    pub state: String,
    #[serde(default = "default_mode")]
    pub mode: String,
    #[serde(default)]
    pub player: Option<String>,
    #[serde(default)]
    pub device: Option<String>,
    #[serde(default)]
    pub audio: Option<String>,
    #[serde(default)]
    pub subtitle: Option<String>,
}

fn default_state() -> String {
    "playing".into()
}
fn default_mode() -> String {
    "direct".into()
}

/// `POST /api/playback/ping` (Bearer) → 204. Upserts the caller's live session.
pub async fn ping(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(body): Json<PingBody>,
) -> Response {
    if let Err(resp) = admitted(&state, &viewer, &body).await {
        return resp;
    }

    let ip = client_ip(&headers, &addr, &state.config.trusted_proxies);
    let network = playback::classify_network(&ip, &settings::local_networks(&state.settings));
    let watcher = viewing::Watcher::new(&viewer.user.id, &ip);
    let (item, opening) = first_sight(&state, &body, &watcher).await;
    let (session_id, playhead) = (body.session_id.clone(), viewing::playhead(&body));
    let ping = ping_of(body);
    ping.hold_back_background_work();
    let beat = state.playback.upsert(
        ping,
        Some(viewer.user.id.clone()),
        viewer.user.username.clone(),
        ip,
        network,
        item.as_ref(),
    );
    // A session another account owns answers 204, as `/playback/stop` does: the
    // endpoint must not double as a way to discover which sessions exist.
    if beat == Beat::Refused {
        return StatusCode::NO_CONTENT.into_response();
    }

    mark_seen(&state, &viewer.user.id).await;
    viewing::follow(&state, &headers, opening).await;
    state.viewings.beat(&session_id, playhead);
    announce(&state, beat);
    StatusCode::NO_CONTENT.into_response()
}

async fn admitted(state: &SharedState, viewer: &Viewer, body: &PingBody) -> Result<(), Response> {
    // An admin just terminated this session: refuse rather than recreate it. The
    // client treats 410 as "stop now".
    if state.playback.is_recently_terminated(&body.session_id) {
        return Err(StatusCode::GONE.into_response());
    }
    visibility::gate(state, viewer, Title::Item(&body.item_id)).await
}

async fn first_sight(
    state: &SharedState,
    body: &PingBody,
    watcher: &viewing::Watcher<'_>,
) -> (Option<MediaItem>, Option<viewing::Opening>) {
    if state.playback.contains(&body.session_id) {
        return (None, None);
    }
    let id = body.item_id.clone();
    let item = (query(&state.db, move |pool| db::get_item(&pool, &id)).await).unwrap_or_default();
    // First beat of a session: pre-warm the text-subtitle cache so a mid-film
    // toggle is a disk read, not a whole-file demux. `extract_pending_locked`
    // dedupes against the pipeline stage and the on-demand endpoint.
    if let Some(item) = item.as_ref() {
        prewarm_subtitles(state, item);
    }
    let opening = item
        .as_ref()
        .map(|item| viewing::opening(body, item, watcher));
    (item, opening)
}

fn ping_of(body: PingBody) -> Ping {
    Ping {
        session_id: body.session_id,
        item_id: body.item_id,
        position_ms: body.position_ms.max(0),
        duration_ms: body.duration_ms,
        state: body.state,
        mode: body.mode,
        player: body.player.unwrap_or_else(|| "KROMA".into()),
        device: body.device.unwrap_or_else(|| "Appareil".into()),
        audio: body.audio,
        subtitle: body.subtitle,
    }
}

fn announce(state: &SharedState, beat: Beat) {
    let count = state.playback.list().len();
    state.events.publish(if beat == Beat::Opened {
        ServerEvent::PlaybackStarted { count }
    } else {
        ServerEvent::PlaybackUpdated { count }
    });
}

fn prewarm_subtitles(state: &SharedState, item: &MediaItem) {
    let Some(abs) = item.abs_path.clone() else {
        return;
    };
    let subs = item.subtitles.clone();
    let data_dir = state.config.data_dir.clone();
    tokio::task::spawn_blocking(move || {
        let _ = crate::infra::subtitles::extract_pending_locked(&data_dir, &abs, &subs, &|| false);
    });
}

async fn mark_seen(state: &SharedState, user_id: &str) {
    if !state.last_seen.due(user_id) {
        return;
    }
    let uid = user_id.to_string();
    let _ = query(&state.db, move |pool| {
        let _ = db::touch_last_seen(&pool, &uid);
        Ok(())
    })
    .await;
}

#[derive(Debug, Deserialize)]
pub struct StopBody {
    #[serde(rename = "sessionId")]
    pub session_id: String,
}

/// `POST /api/playback/stop` (Bearer) → 204. Ends a session and logs it to
/// history immediately (rather than waiting for the reaper).
pub async fn stop(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
    Json(body): Json<StopBody>,
) -> Response {
    // Owner-scoped: naming somebody else's session is a no-op rather than an
    // error, so this cannot be used to probe for session ids.
    if let Some(session) = state.playback.remove_owned(&body.session_id, &user.id) {
        state.viewings.close(&session.id);
        rest_unless_watched(&state, &session.item_id).await;
        let _ = query(&state.db, move |pool| {
            playback::record(&pool, &session);
            Ok(())
        })
        .await;
    }
    let count = state.playback.list().len();
    state.events.publish(ServerEvent::PlaybackStopped { count });
    StatusCode::NO_CONTENT.into_response()
}

async fn rest_unless_watched(state: &SharedState, item_id: &str) {
    let still_watched = state.playback.list().iter().any(|s| s.item_id == item_id);
    if !still_watched {
        state.hls.rest(item_id).await;
    }
}
