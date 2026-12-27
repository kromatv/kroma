//! Servers a test stands in for, answered inside the process. A [`crate::Fetch`]
//! call to an origin one of them serves is ruled on by the egress gate like any
//! other, then answered here: no socket, no curl, no host, so the same test runs
//! natively and as a component. A call made through a proxy is not answered
//! here: it reaches the stand-in only through that proxy. A [`crate::Loopback`]
//! call to one is answered here too, and nothing rules on it.

use std::sync::{Arc, Mutex, PoisonError};

use anyhow::{bail, Result};
use serde::de::DeserializeOwned;

use crate::egress::{self, Decision, BLOCKED};
use crate::peer_key::PeerKey;
use crate::response::{header_in, Response};

/// One call a stand-in received, as the code under test made it: the URL
/// carries the query string, and `headers` the content type of the body.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Received {
    pub method: &'static str,
    pub url: String,
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
}

impl Received {
    /// The path, with neither the origin nor the query string.
    pub fn path(&self) -> &str {
        let after_scheme = self.url.split_once("://").map_or(self.url.as_str(), |(_, rest)| rest);
        let target = after_scheme.find(['/', '?']).map_or("", |at| &after_scheme[at..]);
        target.split_once('?').map_or(target, |(path, _)| path)
    }

    /// The first value of the query parameter `name`, decoded.
    pub fn query(&self, name: &str) -> Option<String> {
        let (_, query) = self.url.split_once('?')?;
        form_urlencoded::parse(query.as_bytes())
            .find(|(key, _)| key == name)
            .map(|(_, value)| value.into_owned())
    }

    /// The first header called `name`, case-insensitively.
    pub fn header(&self, name: &str) -> Option<&str> {
        header_in(&self.headers, name)
    }

    pub fn text(&self) -> String {
        String::from_utf8_lossy(&self.body).into_owned()
    }

    /// The body read as JSON. Panics, naming the body, when it is not.
    pub fn json<T: DeserializeOwned>(&self) -> T {
        serde_json::from_slice(&self.body)
            .unwrap_or_else(|error| panic!("{} {} sent no JSON ({error}): {}", self.method, self.url, self.text()))
    }
}

impl From<&crate::Request<'_>> for Received {
    fn from(request: &crate::Request<'_>) -> Self {
        let (content_type, body) = request.body.unzip();
        let mut headers = request.headers.to_vec();
        headers.extend(content_type.map(|kind| ("content-type".to_string(), kind.to_string())));
        Self {
            method: request.method.as_str(),
            url: request.url.to_string(),
            headers,
            body: body.unwrap_or_default().to_vec(),
        }
    }
}

impl Response {
    /// A response a stand-in answers with.
    pub fn new(status: u16, body: impl Into<Vec<u8>>) -> Self {
        Self {
            status,
            headers: Vec::new(),
            body: body.into(),
        }
    }

    pub fn with_header(mut self, name: &str, value: &str) -> Self {
        self.headers.push((name.to_string(), value.to_string()));
        self
    }
}

impl From<serde_json::Value> for Response {
    fn from(value: serde_json::Value) -> Self {
        Self::new(200, value.to_string()).with_header("content-type", "application/json")
    }
}

impl From<&str> for Response {
    fn from(body: &str) -> Self {
        Self::new(200, body)
    }
}

impl From<String> for Response {
    fn from(body: String) -> Self {
        Self::new(200, body)
    }
}

impl<B: Into<Vec<u8>>> From<(u16, B)> for Response {
    fn from((status, body): (u16, B)) -> Self {
        Self::new(status, body)
    }
}

/// How a stand-in answers one call.
pub type Answer = Arc<dyn Fn(&Received) -> Response + Send + Sync>;

static SERVED: Held<Answer> = Mutex::new(Vec::new());
static KEYS: Held<PeerKey> = Mutex::new(Vec::new());

/// Answer every call to `origin` (`http://name.test`, no trailing slash) with
/// `answer`, until [`stop`] is called with the same origin.
pub fn serve(origin: &str, answer: Answer) {
    hold(&SERVED, origin, answer);
}

/// Show `key` as the certificate key of the stand-in at `origin`, until
/// [`stop`] is called with the same origin.
pub fn show_key(origin: &str, key: PeerKey) {
    hold(&KEYS, origin, key);
}

/// Stop answering `origin`: a call to it goes out as any other again.
pub fn stop(origin: &str) {
    forget(&SERVED, origin);
    forget(&KEYS, origin);
}

type Held<T> = Mutex<Vec<(String, T)>>;

fn hold<T>(list: &Held<T>, origin: &str, value: T) {
    forget(list, origin);
    list.lock()
        .unwrap_or_else(PoisonError::into_inner)
        .push((origin.to_string(), value));
}

fn forget<T>(list: &Held<T>, origin: &str) {
    list.lock()
        .unwrap_or_else(PoisonError::into_inner)
        .retain(|(held, _)| held != origin);
}

fn held_for<T: Clone>(list: &Held<T>, url: &str) -> Option<T> {
    list.lock()
        .unwrap_or_else(PoisonError::into_inner)
        .iter()
        .find(|(origin, _)| within(origin, url))
        .map(|(_, value)| value.clone())
}

pub(crate) fn key_shown(url: &str) -> Option<PeerKey> {
    held_for(&KEYS, url)
}

pub(crate) fn serving(url: &str) -> Option<Answer> {
    held_for(&SERVED, url)
}

pub(crate) fn ruled(purpose: &'static str, method: &'static str, url: &str) -> Result<()> {
    let (_, ruling) = egress::rule_url(purpose, method, url);
    if let Decision::Block(reason) = ruling.decision {
        bail!("{BLOCKED}: {reason}");
    }
    Ok(())
}

fn within(origin: &str, url: &str) -> bool {
    url.strip_prefix(origin)
        .is_some_and(|rest| rest.is_empty() || rest.starts_with(['/', '?']))
}

#[cfg(test)]
mod tests;
