//! The optional HTTPS listener, the certificates it shows, and the plain-HTTP
//! escape hatch a device needs to fetch and trust the self-signed one first.

use std::net::SocketAddr;
use std::path::Path;
use std::sync::Arc;

use anyhow::Context;
use axum::http::uri::Authority;
use axum::http::{header, HeaderMap, StatusCode, Uri};
use axum::response::{IntoResponse, Redirect};
use axum_server::Handle;
use kroma_engine::state;
use kroma_module_host::HostCtx;
use kroma_tls::{ByPeer, Shown};
use tracing::{info, warn};

use crate::api::direct::OverHttps;

/// Where a device fetches the self-signed certificate, to trust it.
pub const CERT_ROUTE: &str = "/api/tls/cert.pem";

const HTTPS_PORT: u16 = 4443;

pub struct Https {
    pub cert_pem: Arc<String>,
    pub shown: Arc<Shown>,
    pub socket: SocketAddr,
    acceptor: ByPeer,
}

impl Https {
    /// The same listener, with the signed certificate for every caller.
    pub fn signed_for_all(self) -> anyhow::Result<Self> {
        let acceptor = ByPeer::signed_for_all(&self.shown)?;
        Ok(Self { acceptor, ..self })
    }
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
                    (header::CONTENT_TYPE, "application/x-pem-file"),
                    (
                        header::CONTENT_DISPOSITION,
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
    let port = https.socket.port();
    axum::Router::new()
        .route(CERT_ROUTE, cert_download_route(https.cert_pem.clone()))
        .fallback(move |headers: HeaderMap, uri: Uri| async move {
            match secure_address(&headers, &uri, port) {
                Some(address) => Redirect::temporary(&address).into_response(),
                None => StatusCode::BAD_REQUEST.into_response(),
            }
        })
}

// The request's own Host header works whether the client reached us by IP or by name.
fn secure_address(headers: &HeaderMap, uri: &Uri, port: u16) -> Option<String> {
    let asked: Authority = headers.get(header::HOST)?.to_str().ok()?.trim().parse().ok()?;
    let name = Some(asked.host()).filter(|name| !name.is_empty())?;
    let path = uri.path_and_query().map_or("/", |path| path.as_str());
    Some(match port {
        443 => format!("https://{name}{path}"),
        port => format!("https://{name}:{port}{path}"),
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

/// The listener on `port` and the certificates it shows, not serving yet.
pub fn prepared(state: &state::SharedState, port: u16) -> anyhow::Result<Https> {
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
    let is_on = state.setting_bool("httpsEnabled", false);
    is_on.then(|| port_for_https(state))
}

/// The port an HTTPS listener binds when there is one.
pub fn port_for_https(state: &state::SharedState) -> u16 {
    let port = u16::try_from(state.setting_i64("httpsPort", HTTPS_PORT.into()));
    port.ok().filter(|port| *port > 0).unwrap_or(HTTPS_PORT)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::api::test_support::{store_settings, test_app, TestApp};

    async fn listening(https: &Https) -> Option<SocketAddr> {
        let handle = Handle::new();
        spawn_https_listener(https, &axum::Router::new(), handle.clone());
        handle.listening().await
    }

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

    #[test]
    fn a_page_is_sent_to_the_host_it_was_asked_from() {
        let sent = |host: &str| {
            let headers = HeaderMap::from_iter([(header::HOST, host.parse().unwrap())]);
            secure_address(&headers, &Uri::from_static("/films?page=2"), 4443)
        };

        let hosts = [
            "nas.local",
            "192.168.1.20:4040",
            "[fd00::20]:4040",
            "[fd00::20]",
            ":4040",
            "",
        ]
        .map(sent);

        assert_eq!(
            hosts.each_ref().map(Option::as_deref),
            [
                Some("https://nas.local:4443/films?page=2"),
                Some("https://192.168.1.20:4443/films?page=2"),
                Some("https://[fd00::20]:4443/films?page=2"),
                Some("https://[fd00::20]:4443/films?page=2"),
                None,
                None,
            ]
        );
    }

    #[tokio::test]
    async fn a_page_asked_for_with_no_host_is_sent_nowhere() {
        let (_t, https) = over_https(4443);
        let asked = axum::http::Request::get("/films")
            .body(axum::body::Body::empty())
            .unwrap();

        let answer = tower::ServiceExt::oneshot(https_redirect_router(&https), asked).await;

        assert_eq!(answer.unwrap().status(), StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn the_standard_https_port_is_left_out_of_where_a_page_is_sent() {
        let (_t, https) = over_https(443);
        let asked = axum::http::Request::get("/films")
            .header(header::HOST, "nas.local:4040")
            .body(axum::body::Body::empty())
            .unwrap();

        let answer = tower::ServiceExt::oneshot(https_redirect_router(&https), asked).await;

        assert_eq!(answer.unwrap().headers()[header::LOCATION], "https://nas.local/films");
    }

    #[tokio::test]
    async fn a_port_another_program_holds_leaves_https_off() {
        let (_t, mut https) = over_https(4443);
        let holding = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        https.socket = "127.0.0.1:0".parse().unwrap();
        let free = listening(&https).await;
        https.socket = holding.local_addr().unwrap();

        let taken = listening(&https).await;

        assert!(free.is_some());
        assert_eq!(taken, None);
    }
}
