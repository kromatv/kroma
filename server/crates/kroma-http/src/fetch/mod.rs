//! The request builder and the executors that send it.

use std::path::PathBuf;

use crate::peer_key::PeerKey;

/// The most an answer read into memory may carry, for a call that names no
/// [`Fetch::max_bytes`] or a larger one. A provider's JSON, an indexer page, a
/// torrent file and a piece of artwork are all far below it.
pub const MAX_HELD_BYTES: u64 = 64 * 1024 * 1024;

#[cfg(any(target_family = "wasm", test))]
mod cookies;
#[cfg(feature = "testing")]
mod faked;
#[cfg(target_family = "wasm")]
pub mod guest;
#[cfg(not(target_family = "wasm"))]
mod native;
mod payload;
#[cfg(not(target_family = "wasm"))]
mod render;
#[cfg(not(target_family = "wasm"))]
mod send;

/// A prepared request: builder-style options, then one of the executors
/// ([`Fetch::get`], [`Fetch::post_json`], [`Fetch::post_form`]). Every executor
/// passes through the process's [`crate::egress`] gate and sink.
#[derive(Debug, Clone)]
pub struct Fetch {
    purpose: &'static str,
    headers: Vec<(String, String)>,
    query: Vec<(String, String)>,
    socks5: Option<String>,
    cookie_jar: Option<PathBuf>,
    digest: Option<(String, String)>,
    max_time_secs: u32,
    max_bytes: Option<u64>,
    max_redirects: Option<u8>,
    http2: bool,
    follow_redirects: bool,
    public_only: bool,
    https_only: bool,
    pinned_key: Option<PeerKey>,
}

impl Default for Fetch {
    fn default() -> Self {
        Self {
            purpose: "unlabelled",
            headers: Vec::new(),
            query: Vec::new(),
            socks5: None,
            cookie_jar: None,
            digest: None,
            max_time_secs: 30,
            max_bytes: None,
            max_redirects: None,
            http2: false,
            follow_redirects: true,
            public_only: false,
            https_only: false,
            pinned_key: None,
        }
    }
}

crate::builder::request_builder!(
    Fetch,
    query = "URL-encoded query parameter (GET only; sent via `--get --data-urlencode`)."
);

impl Fetch {
    /// Why this call leaves the process, as the gate and the journal name it
    /// (default `"unlabelled"`).
    pub fn purpose(mut self, purpose: &'static str) -> Self {
        self.purpose = purpose;
        self
    }

    /// Route this request through a SOCKS5 proxy (`host:port`, or a URL such as
    /// `socks5://user:pass@host:port`). Any scheme is dropped so the proxy always
    /// resolves the name: curl reads `socks5://` as "resolve locally" even under
    /// `--socks5-hostname`. A proxy the gate names replaces this one.
    pub fn socks5(mut self, proxy: impl Into<String>) -> Self {
        self.socks5 = bare_proxy(&proxy.into());
        self
    }

    /// Answer a redirect with the redirect itself instead of following it, for a
    /// URL that came from someone the server should not let steer it elsewhere.
    pub fn no_redirects(mut self) -> Self {
        self.follow_redirects = false;
        self
    }

    pub fn max_redirects(mut self, hops: u8) -> Self {
        self.max_redirects = Some(hops);
        self
    }

    /// Refuse the request unless its host resolves only to public internet
    /// addresses, and pin curl to the one that was checked. Implies
    /// [`Fetch::no_redirects`]. For a URL any account can choose.
    pub fn public_only(mut self) -> Self {
        self.public_only = true;
        self.follow_redirects = false;
        self
    }

    /// Refuse plain HTTP, on the first request and on every redirect.
    pub fn https_only(mut self) -> Self {
        self.https_only = true;
        self
    }

    /// Trust the server only when its certificate carries `key`, whoever signed
    /// it, and refuse plain HTTP. For a device on the house's network, whose
    /// certificate no public authority signs: read its key with
    /// [`Fetch::peer_key`] when the operator pairs it, and keep it.
    pub fn pin_key(self, key: PeerKey) -> Self {
        Self {
            pinned_key: Some(key),
            https_only: true,
            ..self
        }
    }

    /// Refuse a response body larger than `bytes`, so a third-party answer is
    /// bounded before anything parses it. An answer held in memory is refused
    /// past [`MAX_HELD_BYTES`] whatever this says; a download to a file is not.
    pub fn max_bytes(mut self, bytes: u64) -> Self {
        self.max_bytes = Some(bytes);
        self
    }

    #[cfg(not(target_family = "wasm"))]
    fn held_limit(&self) -> u64 {
        self.max_bytes
            .map_or(MAX_HELD_BYTES, |bytes| bytes.min(MAX_HELD_BYTES))
    }

    /// Read + write cookies at `jar` across calls (qBittorrent's SID auth).
    pub fn cookie_jar(mut self, jar: impl Into<PathBuf>) -> Self {
        self.cookie_jar = Some(jar.into());
        self
    }

    /// Answer an HTTP digest challenge as `user` (Roku's developer installer
    /// serves one). The credentials travel in the config on curl's stdin, so
    /// they never reach argv.
    pub fn digest(mut self, user: &str, password: impl Into<String>) -> Self {
        self.digest = Some((user.to_string(), password.into()));
        self
    }

    /// Require HTTP/2 for this request.
    ///
    /// Not a preference: APNs serves HTTP/2 only and refuses an HTTP/1.1
    /// request, so a caller that needs it must be able to say so. Needs a curl
    /// built with nghttp2 (`curl --version` lists `HTTP2`).
    pub fn http2(mut self) -> Self {
        self.http2 = true;
        self
    }

    #[cfg_attr(
        all(not(target_family = "wasm"), not(feature = "testing")),
        allow(dead_code)
    )]
    fn with_query(&self, url: &str) -> String {
        if self.query.is_empty() {
            return url.to_string();
        }
        let encoded = form_urlencoded::Serializer::new(String::new())
            .extend_pairs(self.query.iter().map(|(k, v)| (k.as_str(), v.as_str())))
            .finish();
        let separator = if url.contains('?') { '&' } else { '?' };
        format!("{url}{separator}{encoded}")
    }
}

pub(crate) fn bare_proxy(proxy: &str) -> Option<String> {
    let proxy = proxy.trim();
    let bare = proxy.split_once("://").map_or(proxy, |(_, rest)| rest);
    (!bare.is_empty()).then(|| bare.to_string())
}

#[cfg(test)]
mod tests;
