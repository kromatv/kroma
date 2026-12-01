//! A call made straight to its host on a client the process keeps, outside
//! [`kroma_http::Fetch`], and filed with the egress sink the way `Fetch` files
//! its own.

use std::time::Instant;

use kroma_http::egress::{self, Decision, Exchange};

/// One GET the egress gate let go direct, timed from the ruling until it is
/// [`filed`](DirectCall::filed).
pub struct DirectCall {
    exchange: Exchange,
    started: Instant,
    url: String,
}

impl DirectCall {
    /// The GET `purpose` makes to `url`, or `None` when the gate rules anything
    /// but a direct connection, which is then left to `Fetch`.
    pub fn ruled(purpose: &'static str, url: &str) -> Option<Self> {
        let started = Instant::now();
        let (target, ruling) = egress::rule_url(purpose, "GET", url);
        if ruling.decision != Decision::Direct {
            return None;
        }
        let (host, port) = target.map_or((String::new(), 0), |target| (target.host, target.port));
        let (exchange, _) = Exchange::direct_only(purpose, "GET", host, port, ruling, "");
        Some(Self {
            exchange,
            started,
            url: url.to_string(),
        })
    }

    /// Records the call's status and bytes received, or why it failed.
    pub fn filed(mut self, outcome: Result<(u16, u64), &anyhow::Error>) {
        let exchange = &mut self.exchange;
        exchange.status = outcome.as_ref().ok().map(|(status, _)| *status);
        exchange.bytes_in = outcome.as_ref().map_or(0, |(_, bytes)| *bytes);
        exchange.duration_ms =
            u64::try_from(self.started.elapsed().as_millis()).unwrap_or(u64::MAX);
        exchange.error = outcome
            .err()
            .map(|error| egress::scrubbed(&format!("{error:#}"), &self.url, &exchange.host));
        egress::record(self.exchange);
    }
}
