//! The optional HTTPS listener, the certificates it shows, and the plain-HTTP
//! escape hatch a device needs to fetch and trust the self-signed one first.

use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;

use anyhow::Context;
use axum_server::Handle;
use kroma_engine::state;
use kroma_tls::{ByPeer, Shown};
use tracing::{info, warn};

use crate::api::direct::OverHttps;

pub struct Https {
    pub cert_pem: PathBuf,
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

pub fn cert_download_route(cert_pem: std::sync::Arc<String>) -> axum::routing::MethodRouter {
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
pub fn https_redirect_router(
    https_port: u16,
    cert_pem: Option<std::sync::Arc<String>>,
) -> axum::Router {
    use axum::http::{header, HeaderMap, StatusCode, Uri};
    use axum::response::{IntoResponse, Redirect};

    let mut router = axum::Router::new();
    if let Some(cert_pem) = cert_pem {
        router = router.route("/api/tls/cert.pem", cert_download_route(cert_pem));
    }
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
    let read = |path: &PathBuf| {
        std::fs::read(path).with_context(|| format!("failed to read {}", path.display()))
    };
    let shown = Arc::new(Shown::new(
        &read(&paths.cert_pem)?,
        &read(&paths.key_pem)?,
    )?);
    Ok(Https {
        cert_pem: paths.cert_pem,
        acceptor: ByPeer::new(&shown)?,
        shown,
        socket: kroma_tls::https_addr(&config.host, port),
    })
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
