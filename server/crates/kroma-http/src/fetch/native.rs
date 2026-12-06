//! [`Fetch`]'s executors in a process that can start curl.

use std::path::Path;

use anyhow::{Context, Result};
use serde::de::DeserializeOwned;

use crate::config::{header_line, option_line};
use crate::multipart::FormPart;
use crate::peer_key::PeerKey;
use crate::response::Response;

use super::payload::Payload;
use super::render::body_line;
use super::send::Call;
use super::Fetch;

impl Fetch {
    /// Make a `method` call on a component's behalf through its gateway, as
    /// `username`. The gateway rules on it and files it, so neither this process's
    /// gate nor its sink hears about it.
    pub fn carry(
        &self,
        gateway: &crate::egress::Gateway,
        username: &str,
        method: &str,
        url: &str,
        body: &[u8],
    ) -> Result<Response> {
        let mut config = self.base_config();
        config.push_str(&super::render::gateway_lines(gateway, username));
        config.push_str(&option_line("request", method));
        let file = if body.is_empty() {
            None
        } else {
            let held = body_file(body)?;
            config.push_str(&body_line(held.path()));
            Some(held)
        };
        config.push_str(&option_line("url", url));
        let outcome = crate::curl::run(config, self.held_limit());
        drop(file);
        outcome
    }

    /// [`Self::carry`] for a GET whose body goes to the file at `dest`.
    pub fn carry_download(
        &self,
        gateway: &crate::egress::Gateway,
        username: &str,
        url: &str,
        dest: &Path,
    ) -> Result<Response> {
        let mut config = self.base_config();
        config.push_str(&super::render::gateway_lines(gateway, username));
        config.push_str(&option_line("output", &dest.to_string_lossy()));
        config.push_str(&option_line("url", url));
        crate::curl::run(config, self.held_limit())
    }

    /// [`Self::peer_key`] on a component's behalf through its gateway, as
    /// `username`.
    pub fn carry_peer_key(
        &self,
        gateway: &crate::egress::Gateway,
        username: &str,
        url: &str,
    ) -> Result<PeerKey> {
        let mut config = self.probe_config(url);
        config.push_str(&super::render::gateway_lines(gateway, username));
        key_of(&crate::curl::shown_key(config, self.held_limit())?)
    }

    /// The key the server at `url` shows, read before anything is sent to it:
    /// the connection ends once its certificate has been read. Keep it and
    /// trust it with [`Self::pin_key`].
    pub fn peer_key(&self, url: &str) -> Result<PeerKey> {
        #[cfg(feature = "testing")]
        if let Some(shown) = self.faked_key(url) {
            return shown;
        }
        let shown = self.send(Call::probe(), url, self.probe_config(url))?;
        key_of(&shown)
    }

    fn probe_config(&self, url: &str) -> String {
        let mut config = self.clone().pin_key(PeerKey::placeholder()).base_config();
        config.push_str("verbose\n");
        config.push_str(&option_line("url", url));
        config
    }

    pub fn get(&self, url: &str) -> Result<Response> {
        let mut config = self.base_config();
        if !self.query.is_empty() {
            config.push_str("get\n");
            for (k, v) in &self.query {
                config.push_str(&option_line("data-urlencode", &format!("{k}={v}")));
            }
        }
        config.push_str(&option_line("url", url));
        self.send(Call::get(), url, config)
    }

    /// GET `url` into the file at `dest` rather than into memory, for a body
    /// too large to hold. The response carries the status and headers and an
    /// empty body; `dest` holds whatever was sent, an error page included, so
    /// check the status before keeping it.
    pub fn download(&self, url: &str, dest: &Path) -> Result<Response> {
        let mut config = self.base_config();
        config.push_str(&option_line("output", &dest.to_string_lossy()));
        config.push_str(&option_line("url", url));
        self.send(Call::download(dest), url, config)
    }

    pub fn post_json(&self, url: &str, body: &serde_json::Value) -> Result<Response> {
        self.post_bytes(url, "application/json", &serde_json::to_vec(body)?)
    }

    /// PUT a JSON body.
    pub fn put_json(&self, url: &str, body: &serde_json::Value) -> Result<Response> {
        let body = serde_json::to_vec(body)?;
        let file = body_file(&body)?;
        let config = self.put_json_config(url, file.path());
        self.send(Call::put(Payload::Bytes("application/json", &body)), url, config)
    }

    /// DELETE `url`, with no body.
    pub fn delete(&self, url: &str) -> Result<Response> {
        self.send(Call::delete(), url, self.delete_config(url))
    }

    /// POST a raw byte body (Web Push's `aes128gcm` ciphertext).
    ///
    /// The bytes go through a temp file, not an argv entry: an encrypted body is
    /// arbitrary binary, and a command-line argument cannot carry a NUL and
    /// would be mangled by any non-UTF-8 byte.
    pub fn post_bytes(&self, url: &str, content_type: &str, body: &[u8]) -> Result<Response> {
        let file = body_file(body)?;
        let mut config = self.base_config();
        config.push_str(&header_line("content-type", content_type));
        config.push_str(&body_line(file.path()));
        config.push_str(&option_line("url", url));
        self.send(Call::post(Payload::Bytes(content_type, body)), url, config)
    }

    /// `application/x-www-form-urlencoded` POST (qBittorrent login/actions).
    /// With no fields it is a POST with an empty body rather than a GET, which
    /// is what Roku's ECP wants: the arguments in the query string, nothing else.
    pub fn post_form(&self, url: &str, fields: &[(&str, &str)]) -> Result<Response> {
        self.send(Call::post(Payload::Form(fields)), url, self.form_config(url, fields))
    }

    /// `multipart/form-data` POST (Roku's developer installer takes the channel
    /// zip this way).
    pub fn post_multipart(&self, url: &str, parts: &[(&str, FormPart<'_>)]) -> Result<Response> {
        let config = self.multipart_config(url, parts);
        self.send(Call::post(Payload::Multipart(parts)), url, config)
    }

    /// GET expecting a 2xx JSON body; the common happy path in one call.
    pub fn get_json<T: DeserializeOwned>(&self, url: &str) -> Result<T> {
        self.get(url)?.ensure_ok()?.json()
    }
}

fn key_of(shown: &Response) -> Result<PeerKey> {
    String::from_utf8_lossy(&shown.body).parse()
}

fn body_file(body: &[u8]) -> Result<tempfile::NamedTempFile> {
    use std::io::Write;

    let mut file = tempfile::Builder::new()
        .prefix("kroma-http-body-")
        .tempfile()
        .context("create the curl request body")?;
    file.write_all(body)
        .context("write the curl request body")?;
    file.flush().context("write the curl request body")?;
    Ok(file)
}
