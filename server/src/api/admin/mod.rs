//! Admin console API (`/api/admin/*`). Backs the "Admin Serveur" dashboard:
//! live sessions, system metrics, storage, users, libraries, settings and
//! analytics. Every route is gated by a capability (see [`require`] /
//! [`require_any_admin`]); reads need *any* admin capability, writes need the
//! specific one.
//!
//! Handlers are grouped per managed noun in the submodules below; the
//! server-status / live-sessions / metrics dashboard handlers and the shared
//! capability guards live here.

mod backup;
mod diagnostics;
mod importers;
mod imports;
mod jobs;
mod join_requests;
mod libraries;
mod llm;
mod logs;
mod module_call;
mod module_config;
pub(crate) mod module_dev;
mod module_places;
mod modules;
mod network;
mod notifications;
mod performance;
mod pipeline;
mod reports;
mod settings;
mod setup;
mod sign_in;
mod stats;
mod storage;
pub mod store;
mod transcodes;
mod updates;
mod users;

use std::sync::Arc;

use axum::extract::{OriginalUri, Path as AxPath, Query, Request, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{MethodRouter, get, post};
use axum::Extension;
use axum::Json;
use axum::Router;
use kroma_module_supervisor::Supervisor;
use serde::Deserialize;
use serde_json::json;

use crate::api::error::lerr;
use crate::api::extract::AuthUser;
pub(crate) use crate::api::permission::require;
use crate::api::util::{blocking, query};
use crate::i18n;
use crate::infra::events::ServerEvent;
use crate::model::User;
use crate::state::SharedState;

/// Compose the admin subtree. Nested under `/api/admin` by [`crate::api::router`],
/// so every path here is relative to that prefix. Each managed noun owns its
/// routes in its submodule; the dashboard handlers (status / sessions / metrics)
/// live in this file.
pub fn routes(state: SharedState) -> Router<SharedState> {
    // Core admin routers merged directly; each backend module's routers are
    // mounted behind its enabled-gate (404 when the module is disabled), so a
    // disabled module's whole admin surface disappears. Downloads / VPN /
    // Indexers / Remote are modules, merged via `kroma_module_kernel::mount_admin`
    // below instead.
    let router = Router::new()
        .route("/server", get(server_info))
        .route("/sessions", get(sessions))
        .route("/sessions/{id}/stop", post(terminate_session))
        .route("/metrics", get(metrics))
        .merge(noun_routes())
        .merge(kroma_module_kernel::mount_admin(state.clone()));
    // Installed modules with admin routes: `/api/admin/m/<id>/*` is
    // reverse-proxied to that module. The mount is the module's id, so
    // it needs no declaration and two modules cannot claim the same path.
    // Explicit wildcard routes rather than a `.fallback`: axum 0.8's `nest`
    // drops the nested router's fallback, and its matchit allows a param route
    // to overlap the static ones above (statics win), which 0.7 forbade.
    router
        .route("/m/{id}", axum::routing::any(admin_module_proxy))
        .route("/m/{id}/{*rest}", axum::routing::any(admin_module_proxy))
}

fn noun_routes() -> Router<SharedState> {
    Router::new()
        .merge(users::routes())
        .merge(join_requests::routes())
        .merge(sign_in::routes())
        .merge(reports::routes())
        .merge(libraries::routes())
        .merge(settings::routes())
        .merge(setup::routes())
        .merge(storage::routes())
        .merge(stats::routes())
        .merge(transcodes::routes())
        .merge(jobs::routes())
        .merge(llm::routes())
        .merge(logs::routes())
        .merge(network::routes())
        .merge(diagnostics::routes())
        .merge(importers::routes())
        .merge(imports::routes())
        .merge(modules::routes())
        .merge(module_places::routes())
        .merge(module_config::routes())
        .merge(module_dev::routes())
        .merge(notifications::routes())
        .merge(store::routes())
        .merge(pipeline::routes())
        .merge(performance::routes())
        .merge(backup::routes())
        .merge(updates::routes())
}

/// A noun read and written whole at `path`, and each of its `actions` at
/// `path/<action>`.
pub(crate) fn noun<const N: usize>(
    path: &str,
    whole: MethodRouter<SharedState>,
    actions: [(&str, MethodRouter<SharedState>); N],
) -> Router<SharedState> {
    actions.into_iter().fold(
        Router::new().route(path, whole),
        |router, (action, handler)| router.route(&format!("{path}/{action}"), handler),
    )
}

// Reverse-proxy `/api/admin/m/<id>/*` to module `<id>`; 404 when no
// such module is running. The module sees the path below its own mount, so it
// serves the same routes whether or not the core still proxies to it. The
// module gates the specific capability itself; the floor is applied here so an
// unauthenticated caller never reaches one that forgot to.
async fn admin_module_proxy(
    Extension(sup): Extension<Arc<Supervisor>>,
    AuthUser(user): AuthUser,
    OriginalUri(uri): OriginalUri,
    req: Request,
) -> Result<Response, Response> {
    require_any_admin(&user)?;
    let tail = uri.path().strip_prefix("/api/admin/m/").unwrap_or_default();
    let (id, rest) = tail.split_once('/').unwrap_or((tail, ""));
    match sup.endpoint_of(id) {
        Some(endpoint) => {
            let query = uri.query().map(|q| format!("?{q}")).unwrap_or_default();
            Ok(kroma_module_supervisor::proxy_to(&endpoint, &format!("/{rest}{query}"), req).await)
        }
        None => Ok((StatusCode::NOT_FOUND, "not found").into_response()),
    }
}

// Admin endpoints are always authenticated, so the account-synced preference is
// the right source for server-rendered strings - no `Accept-Language` needed.
fn user_locale(user: &User) -> &'static str {
    i18n::user_locale(user)
}

/// The base the reset and verification links are built on, and the origin the
/// mail relay binds this server to: the configured web URL, else the Remote
/// Access public URL (the same fallback quick-connect links use). `None` when
/// neither is set; the client then composes links from its own origin, which
/// is right for an owner browsing the very server they admin.
pub(crate) fn web_base(state: &SharedState) -> Option<String> {
    state.config.web_url.clone().or_else(|| {
        let url = crate::services::settings::public_url(&state.settings);
        (!url.is_empty()).then_some(url)
    })
}

pub(crate) fn relay_url(state: &SharedState) -> &str {
    state
        .config
        .mail_relay_url
        .as_deref()
        .unwrap_or(crate::services::email::RELAY_URL)
}

// Any management capability unlocks the read-only dashboard panels.
pub(crate) fn require_any_admin(user: &User) -> Result<(), Response> {
    if user.is_any_admin() {
        Ok(())
    } else {
        Err(lerr(
            user_locale(user),
            StatusCode::FORBIDDEN,
            "error.permissionDenied",
        ))
    }
}

/// `GET /api/admin/server` → identity + uptime for the sidebar status card.
pub async fn server_info(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
) -> Result<Response, Response> {
    require_any_admin(&user)?;
    let hostname = sysinfo::System::host_name().unwrap_or_else(|| "kroma".into());
    Ok(Json(crate::api::dto::ServerInfo {
        name: crate::services::settings::server_name(&state.settings),
        hostname,
        version: crate::VERSION,
        uptime_sec: kroma_engine::process_started().elapsed().as_secs(),
        online: true,
        sessions: state.playback.list().len(),
    })
    .into_response())
}

/// `GET /api/admin/sessions` → live "En cours de lecture" sessions.
pub async fn sessions(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
) -> Result<Response, Response> {
    require_any_admin(&user)?;
    Ok(Json(json!({ "sessions": state.playback.list() })).into_response())
}

#[derive(Debug, Deserialize)]
pub struct TerminateBody {
    #[serde(default)]
    pub message: Option<String>,
}

/// `POST /api/admin/sessions/:id/stop` → terminate a live playback session. The
/// owning client (web/TV) receives a `playback.terminate` event over the WS bus,
/// stops the video, and shows `message` (empty → a localized default). Idempotent.
/// `UsersManage`.
pub async fn terminate_session(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
    AxPath(id): AxPath<String>,
    Json(body): Json<TerminateBody>,
) -> Result<Response, Response> {
    require(&user, crate::model::Permission::UsersManage)?;
    // Drop it from the registry (grace window blocks re-registration) + log it.
    if let Some(session) = state.playback.terminate(&id) {
        state.viewings.close(&session.id);
        let _ = query(&state.db, move |pool| {
            crate::services::playback::record(&pool, &session);
            Ok(())
        })
        .await;
    }
    let message = body
        .message
        .map(|m| m.trim().chars().take(200).collect::<String>())
        .unwrap_or_default();
    state.events.publish(ServerEvent::PlaybackTerminate {
        session_id: id,
        message,
    });
    state.events.publish(ServerEvent::PlaybackStopped {
        count: state.playback.list().len(),
    });
    Ok(Json(json!({ "ok": true })).into_response())
}

#[derive(Debug, Deserialize)]
pub struct RangeQuery {
    #[serde(default)]
    pub range: Option<String>,
}

/// `GET /api/admin/metrics?range=live|12h|24h|7d|30d|90d|1y|all` → CPU / RAM /
/// bandwidth now, plus the series over that window.
pub async fn metrics(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
    Query(q): Query<RangeQuery>,
) -> Result<Response, Response> {
    require_any_admin(&user)?;
    let range = crate::infra::metrics::Range::parse(q.range.as_deref().unwrap_or_default());
    if range == crate::infra::metrics::Range::Live {
        return Ok(Json(state.metrics.snapshot()).into_response());
    }
    let metrics = state.metrics.clone();
    let snapshot = blocking(move || metrics.snapshot_over(range)).await?;
    Ok(Json(snapshot).into_response())
}
