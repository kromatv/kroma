//! Servers a test stands in for, answered inside the process. A [`crate::Fetch`]
//! call to an origin one of them serves is ruled on by the egress gate like any
//! other, then answered here: no socket, no curl, no host, so the same test runs
//! natively and as a component. A call made through a proxy is not answered
//! here: it reaches the stand-in only through that proxy.

use std::sync::{Arc, Mutex, PoisonError};

use anyhow::{bail, Result};
use serde::de::DeserializeOwned;

use crate::egress::{self, Decision, BLOCKED};
use crate::response::Response;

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
        self.headers
            .iter()
            .find(|(key, _)| key.eq_ignore_ascii_case(name))
            .map(|(_, value)| value.as_str())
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

static SERVED: Mutex<Vec<(String, Answer)>> = Mutex::new(Vec::new());

/// Answer every call to `origin` (`http://name.test`, no trailing slash) with
/// `answer`, until [`stop`] is called with the same origin.
pub fn serve(origin: &str, answer: Answer) {
    let mut served = SERVED.lock().unwrap_or_else(PoisonError::into_inner);
    served.retain(|(held, _)| held != origin);
    served.push((origin.to_string(), answer));
}

/// Stop answering `origin`: a call to it goes out as any other again.
pub fn stop(origin: &str) {
    SERVED
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .retain(|(held, _)| held != origin);
}

pub(crate) fn serving(url: &str) -> Option<Answer> {
    let served = SERVED.lock().unwrap_or_else(PoisonError::into_inner);
    served
        .iter()
        .find(|(origin, _)| within(origin, url))
        .map(|(_, answer)| Arc::clone(answer))
}

pub(crate) fn answer(purpose: &'static str, answer: &Answer, received: &Received) -> Result<Response> {
    let (_, ruling) = egress::rule_url(purpose, received.method, &received.url);
    if let Decision::Block(reason) = ruling.decision {
        bail!("{BLOCKED}: {reason}");
    }
    Ok(answer(received))
}

fn within(origin: &str, url: &str) -> bool {
    url.strip_prefix(origin)
        .is_some_and(|rest| rest.is_empty() || rest.starts_with(['/', '?']))
}

#[cfg(test)]
mod tests;
