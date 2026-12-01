//! How a TMDB lookup leaves the process: through a transport that keeps its
//! connections when one is installed, else one [`Fetch`] per lookup.

use std::sync::OnceLock;

use anyhow::Result;
use kroma_http::{Fetch, Response};

/// One TMDB GET, as a [`Kept`] transport makes it.
pub struct Ask<'a> {
    pub purpose: &'static str,
    pub url: &'a str,
    pub headers: &'a [(&'static str, String)],
    pub query: &'a [(&'a str, String)],
    pub max_time_secs: u32,
}

/// Answers an [`Ask`] over connections kept between lookups, or `None` to
/// leave it to [`Fetch`].
pub type Kept = fn(&Ask<'_>) -> Option<Result<Response>>;

static KEPT: OnceLock<Kept> = OnceLock::new();

/// Has every TMDB lookup of this process tried on `kept` first. Once per
/// process; a later call is ignored.
pub fn keep_connections(kept: Kept) {
    let _ = KEPT.set(kept);
}

pub(super) fn get(ask: &Ask<'_>) -> Result<Response> {
    send(KEPT.get().copied(), ask)
}

fn send(kept: Option<Kept>, ask: &Ask<'_>) -> Result<Response> {
    kept.and_then(|kept| kept(ask))
        .unwrap_or_else(|| through_fetch(ask))
}

fn through_fetch(ask: &Ask<'_>) -> Result<Response> {
    let mut request = Fetch::new()
        .purpose(ask.purpose)
        .max_time(ask.max_time_secs);
    for (name, value) in ask.headers {
        request = request.header(name, value.as_str());
    }
    for (name, value) in ask.query {
        request = request.query(name, value.as_str());
    }
    request.get(ask.url)
}

#[cfg(test)]
mod tests;
