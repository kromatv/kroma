//! The host callbacks, on the core's own Unix socket and nowhere else, for any
//! token the supervisor minted.

use std::sync::Arc;

use axum::extract::{Path, Request};
use axum::http::header::AUTHORIZATION;
use axum::http::{HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::{Extension, Router};
use kroma_module_supervisor::Supervisor;
use tower_http::trace::TraceLayer;

use super::extract::bearer_from_headers;
use super::router::module_proxy;
use super::{host_config, host_events, host_identity, host_jobs, host_lan};
use crate::state::SharedState;

/// The router on the core's own Unix socket, where a module calls back: the host
/// callbacks and the reverse proxy to the points of a peer module it declared,
/// and none of the routes a client of the server reaches.
pub fn router(
    state: SharedState,
    supervisor: Arc<Supervisor>,
    subscriptions: Arc<host_events::Subscriptions>,
) -> Router {
    let api = host_routes(&state, &supervisor, &subscriptions)
        .route("/module/{id}/{*rest}", axum::routing::any(peer_proxy))
        .layer(Extension(supervisor.clone()))
        .route_layer(axum::middleware::from_fn_with_state(
            (state.clone(), supervisor),
            super::profiling::profile,
        ));
    Router::new()
        .nest("/api", api)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

async fn peer_proxy(
    Extension(supervisor): Extension<Arc<Supervisor>>,
    Path((id, rest)): Path<(String, String)>,
    mut req: Request,
) -> Response {
    let carried = bearer_from_headers(req.headers())
        .and_then(|bearer| supervisor.peer_bearer(&bearer, &id, &rest))
        .and_then(|token| HeaderValue::from_str(&format!("Bearer {token}")).ok());
    let Some(carried) = carried else {
        return (StatusCode::FORBIDDEN, "not a point this module declares").into_response();
    };
    req.headers_mut().insert(AUTHORIZATION, carried);
    module_proxy(Extension(supervisor), Path((id, rest)), req).await
}

fn host_routes(
    state: &SharedState,
    supervisor: &Arc<Supervisor>,
    subscriptions: &Arc<host_events::Subscriptions>,
) -> Router<SharedState> {
    kroma_module_supervisor::host_router::<SharedState>(
        supervisor.clone(),
        kroma_module_host::SettingReachOf(crate::services::settings::reach_of_setting),
        kroma_module_host::NetworkPolicyOf(state.network.clone()),
    )
    .merge(host_config::routes())
    .merge(host_identity::routes())
    .merge(host_lan::routes())
    .merge(host_jobs::routes())
    .merge(host_events::routes(
        supervisor.clone(),
        subscriptions.clone(),
    ))
}

#[cfg(test)]
mod tests {
    use axum::http::{HeaderMap, StatusCode};
    use serde_json::json;

    use crate::api::test_support::{TestApp, get, installed_module, raw, test_app, text};

    #[tokio::test]
    async fn the_module_socket_answers_none_of_the_routes_a_client_reaches() {
        let t = test_app();
        let client_routes = [
            ("GET", "/api/auth/config"),
            ("POST", "/api/handoff/announce"),
            ("POST", "/api/handoff/poll"),
            ("GET", "/api/handoff/devices"),
            ("GET", "/api/movies"),
            ("GET", "/api/admin/modules"),
        ];

        for (method, path) in client_routes {
            let (on_web, _, _) = raw(&t.app, method, path, Some(&t.token), None, &[]).await;
            let (on_seam, _, _) = raw(&t.seam, method, path, Some(&t.token), None, &[]).await;

            assert_ne!(
                on_web,
                StatusCode::NOT_FOUND,
                "{method} {path} on the web listener"
            );
            assert_eq!(
                on_seam,
                StatusCode::NOT_FOUND,
                "{method} {path} on the module socket"
            );
        }
    }

    #[tokio::test]
    async fn the_module_socket_serves_the_host_callbacks_and_the_peer_proxy() {
        let t = test_app();
        installed_module(
            &t,
            "com.example.absent",
            r#", "contributes": [{ "point": "com.example.absent/p" }]"#,
        );
        let caller = installed_module(
            &t,
            "com.example.caller",
            r#", "consumes": [{ "point": "com.example.absent/p" }]"#,
        );

        let (callback, _, _) = raw(
            &t.seam,
            "GET",
            "/api/_host/enabled?id=tv.kroma.vpn",
            Some("test-host-token"),
            None,
            &[],
        )
        .await;
        let (proxy, body) = text(
            &t.seam,
            "GET",
            "/api/module/com.example.absent/_port/com.example.absent/p/m",
            Some(&caller),
            None,
        )
        .await;

        assert_eq!(callback, StatusCode::OK);
        assert_eq!(
            (proxy, body.as_str()),
            (StatusCode::NOT_FOUND, "module not running")
        );
    }

    const PEER: &str = "tv.kroma.peer";

    fn echoing_the_bearer() -> axum::Router {
        axum::Router::new().fallback(|headers: HeaderMap| async move {
            headers
                .get("authorization")
                .and_then(|value| value.to_str().ok())
                .unwrap_or_default()
                .to_string()
        })
    }

    fn caller_of_one_point_of_the_peer(t: &TestApp) -> String {
        installed_module(
            t,
            PEER,
            r#", "contributes": [{ "point": "tv.kroma.peer/one" }, { "point": "tv.kroma.peer/two" }]"#,
        );
        let caller = installed_module(
            t,
            "tv.kroma.caller",
            r#", "consumes": [{ "point": "tv.kroma.peer/one" }]"#,
        );
        t.supervisor.stand_in(PEER, echoing_the_bearer());
        caller
    }

    #[tokio::test]
    async fn a_module_calls_a_point_it_declared_and_the_peer_hears_its_own_token() {
        let t = test_app();
        let caller = caller_of_one_point_of_the_peer(&t);

        let (status, carried) = text(
            &t.seam,
            "POST",
            "/api/module/tv.kroma.peer/_port/tv.kroma.peer/one/ping",
            Some(&caller),
            None,
        )
        .await;

        assert_eq!(status, StatusCode::OK);
        assert_eq!(carried, format!("Bearer {}", t.supervisor.port_token(PEER)));
    }

    #[tokio::test]
    async fn a_module_reaches_nothing_of_a_peer_but_the_points_it_declared() {
        let t = test_app();
        let caller = caller_of_one_point_of_the_peer(&t);
        let tails = [
            "_port/tv.kroma.peer/two/ping",
            "_job/run/peer.sweep",
            "_event/item.updated",
            "settings",
            "_port/tv.kroma.peer/one/../two/ping",
            "_port/tv.kroma.peer/one/%2e%2e/two/ping",
            "_port/tv.kroma.peer/one/%252e%252e/two/ping",
            "_port/tv.kroma.peer/one",
        ];

        for tail in tails {
            let uri = format!("/api/module/{PEER}/{tail}");
            let (status, _) = text(&t.seam, "POST", &uri, Some(&caller), None).await;

            assert_eq!(status, StatusCode::FORBIDDEN, "{tail}");
        }
    }

    #[tokio::test]
    async fn a_call_to_a_peer_that_names_no_module_is_refused() {
        let t = test_app();
        caller_of_one_point_of_the_peer(&t);
        let uri = "/api/module/tv.kroma.peer/_port/tv.kroma.peer/one/ping";

        let (anonymous, _) = text(&t.seam, "POST", uri, None, None).await;
        let (with_the_peers_token, _) = text(
            &t.seam,
            "POST",
            uri,
            Some(&t.supervisor.port_token(PEER)),
            None,
        )
        .await;

        assert_eq!(anonymous, StatusCode::FORBIDDEN);
        assert_eq!(with_the_peers_token, StatusCode::FORBIDDEN);
    }

    #[tokio::test]
    async fn a_module_resolving_a_point_of_a_peer_is_handed_no_token() {
        let t = test_app();
        let caller = caller_of_one_point_of_the_peer(&t);

        let (status, answers) = get(
            &t.seam,
            "/api/_host/contributions?point=tv.kroma.peer/one",
            Some(&caller),
        )
        .await;

        assert_eq!(status, StatusCode::OK);
        assert_eq!(answers[0]["module_id"], json!(PEER));
        assert_eq!(answers[0]["token"], json!(""));
    }
}
