//! The live-session heartbeats that feed the admin dashboard.

use std::net::SocketAddr;

use axum::extract::{ConnectInfo, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use kroma_media::subtitles::Reading;
use serde::Deserialize;

use crate::api::extract::AuthUser;
use crate::api::util::{client_ip, query};
use crate::api::visibility::{self, AuthViewer, Title, Viewer};
use crate::db;
use crate::infra::events::ServerEvent;
use crate::model::{MediaItem, User};
use crate::services::playback::{self, Beat, Ping, Watcher};
use crate::services::settings;
use crate::services::video_engine;
use crate::state::SharedState;

use super::viewing;

/// A heartbeat is a few hundred bytes; this bounds one before it is parsed.
pub const MAX_BEAT_BYTES: usize = 16 * 1024;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PingBody {
    pub session_id: String,
    pub item_id: String,
    pub position_ms: i64,
    pub duration_ms: Option<i64>,
    #[serde(default = "default_state")]
    pub state: String,
    #[serde(default = "default_mode")]
    pub mode: String,
    pub player: Option<String>,
    pub device: Option<String>,
    pub audio: Option<String>,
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
) -> Result<StatusCode, Response> {
    let player = Player {
        viewer: &viewer,
        addr,
        headers: &headers,
    };
    beat(&state, player, body).await
}

/// Whose player a beat comes from, and the request that carried it.
pub struct Player<'a> {
    pub viewer: &'a Viewer,
    pub addr: SocketAddr,
    pub headers: &'a HeaderMap,
}

/// Upserts the live session `body` names, and tells modules and dashboards of
/// it.
pub async fn beat(
    state: &SharedState,
    player: Player<'_>,
    mut body: PingBody,
) -> Result<StatusCode, Response> {
    let Player {
        viewer,
        addr,
        headers,
    } = player;
    body.position_ms = body.position_ms.max(0);
    admitted(state, viewer, &body).await?;

    let ip = client_ip(headers, &addr, &state.config.trusted_proxies);
    let watcher = watcher_of(state, &viewer.user, ip);
    let (item, opening) = first_sight(state, &body, &watcher).await;
    let (session_id, playhead) = (body.session_id.clone(), viewing::playhead(&body));
    let ping = ping_of(body);
    ping.hold_back_background_work();
    let beat = state.playback.upsert(ping, watcher, item.as_ref());
    // A session another account owns answers 204, as `/playback/stop` does: the
    // endpoint must not double as a way to discover which sessions exist.
    if beat == Beat::Refused {
        return Ok(StatusCode::NO_CONTENT);
    }

    mark_seen(state, &viewer.user.id);
    viewing::follow(state, headers, opening).await;
    state.viewings.beat(&session_id, playhead);
    announce(state, beat);
    Ok(StatusCode::NO_CONTENT)
}

fn watcher_of(state: &SharedState, user: &User, ip: String) -> Watcher {
    Watcher {
        user_id: user.id.clone(),
        username: user.username.clone(),
        network: playback::classify_network(&ip, &settings::local_networks(&state.settings)),
        ip,
    }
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
    watcher: &Watcher,
) -> (Option<MediaItem>, Option<viewing::Opening>) {
    if state.playback.contains(&body.session_id) {
        return (None, None);
    }
    let id = body.item_id.clone();
    let item = (query(&state.db, move |pool| db::get_item(&pool, &id)).await).unwrap_or_default();
    // First beat of a session: pre-warm the text-subtitle cache so a mid-film
    // toggle is a disk read, not a whole-file demux. `extract_pending_locked`
    // dedupes against the pipeline stage and the on-demand endpoint.
    let _ = item.as_ref().map(|item| prewarm_subtitles(state, item));
    let opening = item
        .as_ref()
        .map(|item| viewing::opening(body, item, watcher));
    (item, opening)
}

fn ping_of(body: PingBody) -> Ping {
    Ping {
        session_id: body.session_id,
        item_id: body.item_id,
        position_ms: body.position_ms,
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
    let (data_dir, engine) = (state.config.data_dir.clone(), video_engine::offered(state));
    tokio::task::spawn_blocking(move || {
        let reading = Reading { engine, cancel: &|| false };
        let _ = crate::infra::subtitles::extract_pending_locked((&data_dir, &abs), &subs, &reading);
    });
}

fn mark_seen(state: &SharedState, user_id: &str) {
    if !state.last_seen.due(user_id) {
        return;
    }
    let (pool, uid) = (state.db.clone(), user_id.to_string());
    tokio::task::spawn_blocking(move || db::touch_last_seen(&pool, &uid));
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
