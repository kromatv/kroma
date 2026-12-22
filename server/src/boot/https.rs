//! The optional HTTPS listener, the certificates it shows, and the plain-HTTP
//! escape hatch a device needs to fetch and trust the self-signed one first.

use std::net::SocketAddr;
use std::path::Path;
use std::sync::Arc;

use anyhow::Context;
use axum_server::Handle;
use kroma_engine::state;
use kroma_tls::{ByPeer, Shown};
use tracing::{info, warn};

use crate::api::direct::OverHttps;

/// Where a device fetches the self-signed certificate, to trust it.
pub const CERT_ROUTE: &str = "/api/tls/cert.pem";

pub struct Https {
    pub cert_pem: Arc<String>,
    pub shown: Arc<Shown>,
    pub socket: SocketAddr,
    acceptor: ByPeer,
}

pub fn spawn_https_listener(https: &Https, app: &axum::Router, handle: Handle<SocketAddr>) {
    let socket = https.socket;
    let acceptor = https.acceptor.clone();
    info!("KROMA listening on https://{socket}  (self-signed)");
    let app_https = app.clone().layer(axum::Extension(OverHttps));
    tokio::spawn(async move {
        if let Err(e) = axum_server::bind(socket)
            .acceptor(acceptor)
            .handle(handle)
            .serve(app_https.into_make_service_with_connect_info::<SocketAddr>())
            .await
        {
            warn!(error = %e, "HTTPS listener stopped");
        }
    });
}

pub fn cert_download_route(cert_pem: Arc<String>) -> axum::routing::MethodRouter {
    axum::routing::get(move || {
        let pem = cert_pem.clone();
        async move {
            (
                [
                    (axum::http::header::CONTENT_TYPE, "application/x-pem-file"),
                    (
                        axum::http::header::CONTENT_DISPOSITION,
                        "attachment; filename=\"kroma-cert.pem\"",
                    ),
                ],
                (*pem).clone(),
            )
        }
    })
}

// Keeps the cert download on plain HTTP so a device can trust the self-signed
// cert first. 307 (not 303) so non-GET calls keep their method + body, and
// temporary so browsers don't cache it past a later toggle-off.
pub fn https_redirect_router(https: &Https) -> axum::Router {
    use axum::http::{header, HeaderMap, StatusCode, Uri};
    use axum::response::{IntoResponse, Redirect};

    let https_port = https.socket.port();
    let router =
        axum::Router::new().route(CERT_ROUTE, cert_download_route(https.cert_pem.clone()));
    router.fallback(move |headers: HeaderMap, uri: Uri| async move {
        // The request's own Host header works whether the client reached us by IP or by name.
        let host = headers
            .get(header::HOST)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("");
        let hostname = host.split(':').next().unwrap_or("").trim();
        if hostname.is_empty() {
            return StatusCode::BAD_REQUEST.into_response();
        }
        let path = uri.path_and_query().map(|p| p.as_str()).unwrap_or("/");
        let target = if https_port == 443 {
            format!("https://{hostname}{path}")
        } else {
            format!("https://{hostname}:{https_port}{path}")
        };
        Redirect::temporary(&target).into_response()
    })
}

// `None` when disabled or when cert/config setup fails (logged; HTTP still serves).
pub fn build_https(state: &state::SharedState) -> Option<Https> {
    let port = https_port(state)?;
    match prepared(state, port) {
        Ok(https) => Some(https),
        Err(e) => {
            warn!(error = %format!("{e:#}"), "HTTPS enabled but the certificate could not be prepared; serving HTTP only");
            None
        }
    }
}

fn prepared(state: &state::SharedState, port: u16) -> anyhow::Result<Https> {
    let config = &state.config;
    // The rustls crypto provider must be installed before any TLS config is built.
    kroma_tls::install_crypto_provider();
    let paths = kroma_tls::ensure_self_signed(&config.tls_dir(), &config.tls_extra_sans)?;
    let cert_pem = pem_at(&paths.cert_pem)?;
    let shown = Shown::new(cert_pem.as_bytes(), pem_at(&paths.key_pem)?.as_bytes())?;
    let shown = Arc::new(shown);
    Ok(Https {
        cert_pem: Arc::new(cert_pem),
        acceptor: ByPeer::new(&shown)?,
        shown,
        socket: kroma_tls::https_addr(&config.host, port),
    })
}

fn pem_at(path: &Path) -> anyhow::Result<String> {
    std::fs::read_to_string(path).with_context(|| format!("failed to read {}", path.display()))
}

/// Whether plain HTTP only sends a client on to HTTPS. Off by default: a hard
/// redirect onto a self-signed origin walls every client behind a trust prompt,
/// and some TV and native clients cannot take it.
pub fn redirects(state: &state::SharedState) -> bool {
    state
        .config
        .https_redirect_override
        .unwrap_or_else(|| state.settings.get_bool("httpsRedirect", false))
}

/// The port the HTTPS listener binds, `None` while HTTPS is off.
pub fn https_port(state: &state::SharedState) -> Option<u16> {
    let config = &state.config;
    let enabled = config
        .https_override
        .unwrap_or_else(|| state.settings.get_bool("httpsEnabled", false));
    if !enabled {
        return None;
    }
    Some(
        config
            .https_port_override
            .unwrap_or_else(|| state.settings.get_i64("httpsPort", 4443).clamp(1, 65535) as u16),
    )
}

#[cfg(test)]
mod tests {
    use axum::http::{header, StatusCode};
    use serde_json::json;

    use super::*;
    use crate::api::test_support::{store_settings, test_app, TestApp};

    fn over_https(port: u16) -> (TestApp, Https) {
        let t = test_app();
        let port = json!(port.to_string());
        store_settings(&t, &[("httpsEnabled", json!(true)), ("httpsPort", port)]);
        let https = build_https(&t.state).expect("a listener");
        (t, https)
    }

    #[test]
    fn https_is_off_until_the_admin_turns_it_on_and_so_is_the_redirect() {
        let t = test_app();

        assert!(build_https(&t.state).is_none());
        assert!(!redirects(&t.state));
        store_settings(&t, &[("httpsRedirect", json!(true))]);
        assert!(redirects(&t.state));
    }

    #[test]
    fn a_folder_that_cannot_hold_a_certificate_leaves_plain_http() {
        let t = test_app();
        store_settings(&t, &[("httpsEnabled", json!(true))]);
        std::fs::write(t.state.config.tls_dir(), "a file in the way").unwrap();

        assert!(build_https(&t.state).is_none());
    }

    #[tokio::test]
    async fn plain_http_hands_the_certificate_out_and_sends_the_rest_on() {
        let (_t, https) = over_https(4443);
        let router = https_redirect_router(&https);
        let asked = |path: &str| {
            axum::http::Request::get(path)
                .header(header::HOST, "nas.local:4040")
                .body(axum::body::Body::empty())
                .unwrap()
        };

        let certificate = tower::ServiceExt::oneshot(router.clone(), asked(CERT_ROUTE)).await;
        let page = tower::ServiceExt::oneshot(router, asked("/films?page=2")).await;

        assert_eq!(certificate.unwrap().status(), StatusCode::OK);
        let page = page.unwrap();
        assert_eq!(page.status(), StatusCode::TEMPORARY_REDIRECT);
        assert_eq!(
            page.headers()[header::LOCATION],
            "https://nas.local:4443/films?page=2"
        );
    }
}
