mod flags;

use std::sync::Arc;

use axum::extract::{Path, Request, State};
use axum::handler::HandlerWithoutStateExt;
use axum::http::StatusCode;
use axum::middleware::{Next, from_fn, from_fn_with_state};
use axum::response::{IntoResponse, Response};
use axum::{Extension, Router};
use kroma_module_supervisor::Supervisor;
use tower::ServiceExt;
use tower_http::compression::predicate::{NotForContentType, Predicate, SizeAbove};
use tower_http::compression::{CompressionLayer, DefaultPredicate};
use tower_http::services::{ServeDir, ServeFile};
use tower_http::trace::TraceLayer;

use super::admin::module_dev::DevEntries;
use super::spa::{accepts_html, earlier_part, spa_cache_headers};
use super::{
    accounts, admin, avatars, cast, chapters, chosen_art, diagnostics, direct, discover, handoff, home,
    images, inbound, invites, mail, media, metadata, modules, monitoring, notifications,
    on_screen, online_subs, opening, origin, passkeys, people, pin, playback, plugin, presence, profiling, recommend,
    releases, rematch, remote_art, reports, requests, search, sent, server_status, splash, sso, stream, suggest,
    themes, title_edits, together, trailers, ui_actions, ws,
};
use crate::api::error::json_error;
use crate::api::extract::{Authenticated, bearer_from_headers, session_user};
use crate::model::flags::Flag;
use crate::state::SharedState;

// Rejects a missing/expired/unknown bearer with 401 before the handler runs,
// so the catalogue can't be listed anonymously.
async fn require_session(
    State(state): State<SharedState>,
    mut req: Request,
    next: Next,
) -> Response {
    let Some(token) = bearer_from_headers(req.headers()) else {
        return json_error(StatusCode::UNAUTHORIZED, "authentication required");
    };
    match session_user(&state, token).await {
        Ok(Some(user)) => {
            req.extensions_mut().insert(Authenticated(user));
            next.run(req).await
        }
        _ => json_error(StatusCode::UNAUTHORIZED, "authentication required"),
    }
}

// Reverse-proxies to the installed module's process; the module validates the
// forwarded bearer itself against the shared DB.
pub(super) async fn module_proxy(
    Extension(sup): Extension<Arc<Supervisor>>,
    Path((id, rest)): Path<(String, String)>,
    req: Request,
) -> Response {
    let answer = proxied(&sup, (&id, &rest), req).await;
    answer.unwrap_or_else(|| (StatusCode::NOT_FOUND, "module not running").into_response())
}

/// What the module `id` answers `req` with at `rest`, or `None` while it does
/// not run.
pub(super) async fn proxied(
    sup: &Supervisor,
    (id, rest): (&str, &str),
    req: Request,
) -> Option<Response> {
    let endpoint = sup.endpoint_of(id)?;
    let query = req.uri().query().map_or(String::new(), |q| format!("?{q}"));
    Some(kroma_module_supervisor::proxy_to(&endpoint, &format!("/{rest}{query}"), req).await)
}

fn module_routes() -> Router<SharedState> {
    Router::new().route("/module/{id}/{*rest}", axum::routing::any(module_proxy))
}

/// Build the application router: `/api` route groups (public + session-gated),
/// the module reverse proxy and the modules' own files, under CORS, then the web
/// client's files, compression and tracing. The web client's files are read by
/// the page they belong to, and a browser keeps one copy of each only as long as
/// no answer depends on who asks. The host callbacks are on the core's own socket
/// only ([`seam::router`]).
pub fn router(state: SharedState, supervisor: Arc<Supervisor>) -> Router {
    let api = api_routes(&state, supervisor);

    // Installed modules' frontend (Module Federation) assets, served from
    // `<data>/modules/<id>/fe/` at `/modules/<id>/*`, same origin as the API and
    // BEFORE the SPA fallback so an installed remote's `remoteEntry.js` resolves.
    let cors = origin::cors(&state.config, state.direct.origins());
    let api = api.fallback(no_such_route).layer(from_fn(sent::encode));
    let app = Router::new()
        .nest("/api", api)
        .merge(plugin::asset_routes())
        .layer(cors);
    let app = with_web_shell(app, &state);

    // Not the media: video, audio and segments are compressed already, and so are the images the
    // default predicate skips.
    let compression = CompressionLayer::new().compress_when(
        DefaultPredicate::new()
            .and(SizeAbove::new(sent::WORTH_COMPRESSING))
            .and(NotForContentType::new("video/"))
            .and(NotForContentType::new("audio/"))
            .and(NotForContentType::new("application/vnd.apple.mpegurl")),
    );

    app.layer(compression)
        .layer(from_fn_with_state(state.clone(), inbound::tally))
        .layer(from_fn(spa_cache_headers))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

// The admin subtree self-gates per-handler (permission checks), so it lives
// outside the blanket content layer. A notification button runs these same
// routes, so a press passes every gate a direct call would.
fn api_routes(state: &SharedState, supervisor: Arc<Supervisor>) -> Router<SharedState> {
    let presses = notifications::ButtonRoutes::default();
    let api = public_routes(state)
        .merge(content_routes(state))
        .merge(accounts::kept_from_kids(state, module_routes()))
        .nest("/admin", admin::routes())
        .layer(from_fn_with_state(state.clone(), remote_art::serve_art))
        .layer(Extension(supervisor.clone()))
        .layer(Extension(Arc::new(DevEntries::default())))
        .layer(Extension(presses.clone()))
        .route_layer(from_fn_with_state(
            (state.clone(), supervisor),
            profiling::profile,
        ));
    presses.hold(api.clone().with_state(state.clone()));
    api
}

fn public_routes(state: &SharedState) -> Router<SharedState> {
    // A media element cannot attach a bearer, so the byte routes carry their credential in the URL
    // (see `media_ticket`): they are not open.
    Router::new()
        .merge(accounts::routes())
        .merge(passkeys::routes())
        .merge(sso::routes())
        .merge(pin::routes())
        .merge(handoff::public_routes(state.clone()))
        .merge(invites::routes())
        .merge(mail::routes())
        .merge(avatars::routes())
        .merge(presence::browsed(state, images::routes()))
        .merge(presence::browsed(state, remote_art::routes()))
        .merge(splash::routes())
        .merge(server_status::public_routes())
        .merge(direct::public_routes())
        .merge(stream::routes())
        .merge(online_subs::public_routes())
        .merge(themes::routes())
        .merge(trailers::public_routes())
        .merge(modules::public_routes())
        .merge(diagnostics::routes())
        .merge(ws::routes())
}

fn content_routes(state: &SharedState) -> Router<SharedState> {
    // A valid session, so knowing the URL lists nothing.
    Router::new()
        .merge(browsed_content_routes(state))
        .merge(chapters::routes())
        .merge(server_status::routes())
        .merge(direct::routes())
        .merge(stream::protected_routes())
        .merge(metadata::routes())
        .merge(recommend::routes())
        .merge(suggest::routes())
        .merge(online_subs::routes())
        .merge(playback::routes())
        .merge(cast::routes())
        .merge(handoff::routes())
        .merge(flags::behind(state, Flag::WatchTogether, together::routes()))
        .merge(flags::behind(state, Flag::OnScreen, on_screen::routes()))
        .merge(trailers::routes())
        .merge(rematch::routes())
        .merge(chosen_art::routes())
        .merge(title_edits::routes())
        .merge(accounts::kept_from_kids(state, monitoring::routes()))
        .merge(accounts::kept_from_kids(state, requests::routes()))
        .merge(reports::routes())
        .merge(notifications::routes())
        .merge(releases::routes())
        .merge(modules::routes().merge(ui_actions::routes(state)))
        .route_layer(from_fn_with_state(state.clone(), require_session))
}

fn browsed_content_routes(state: &SharedState) -> Router<SharedState> {
    let routes = Router::new()
        .merge(media::routes())
        .merge(search::routes())
        .merge(people::routes())
        .merge(home::routes())
        .merge(accounts::kept_from_kids(state, discover::routes()));
    presence::browsed(state, routes)
}

async fn no_such_route() -> StatusCode {
    StatusCode::NOT_FOUND
}

fn with_web_shell(app: Router<SharedState>, state: &SharedState) -> Router<SharedState> {
    // A page navigation falls back to the shell; any other miss is a 404, but for a part an
    // earlier build had, which a tab still open on it asks for. `precompressed_*` serves
    // the build's `.br` and `.gz` files, which cost the NAS no CPU. No KROMA_WEB_DIR in
    // development.
    let Some(web_dir) = state.config.web_dir.clone() else {
        return app;
    };
    let shell_path = web_dir.join("_shell.html");
    let shell = ServeFile::new(&shell_path)
        .precompressed_br()
        .precompressed_gzip();
    let state = state.clone();
    let navigation_only = move |req: Request| async move {
        if !accepts_html(req.headers()) {
            return earlier_part(&state.config, req).await;
        }
        if opening::may_open_on_sign_in(&req) {
            if let Some(page) = opening::page(&state, &shell_path).await {
                return page;
            }
        }
        shell.oneshot(req).await.into_response()
    };
    app.fallback_service(
        ServeDir::new(web_dir)
            .precompressed_br()
            .precompressed_gzip()
            .fallback(navigation_only.into_service()),
    )
}
