//! One call, start to finish: the gate's ruling, curl, and the record the sink
//! hears afterwards.

use std::path::Path;
use std::time::Instant;

use anyhow::{anyhow, Result};

use crate::address::WebTarget;
use crate::curl::{run, shown_key};
use crate::egress::{self, scrubbed, Decision, Exchange, Gateway, Route, Ruling, BLOCKED};
use crate::pin::public_resolve_line;
use crate::response::Response;

use super::bare_proxy;
use super::payload::Payload;
use super::render::{gateway_lines, proxy_lines};
use super::Fetch;

pub(super) struct Call<'a> {
    pub(super) method: &'static str,
    pub(super) payload: Payload<'a>,
    pub(super) output: Option<&'a Path>,
    runner: fn(String, u64) -> Result<Response>,
}

impl<'a> Call<'a> {
    pub(super) fn get() -> Self {
        Self {
            method: "GET",
            payload: Payload::Empty,
            output: None,
            runner: run,
        }
    }

    pub(super) fn probe() -> Self {
        Self {
            runner: shown_key,
            ..Self::get()
        }
    }

    pub(super) fn download(dest: &'a Path) -> Self {
        Self {
            output: Some(dest),
            ..Self::get()
        }
    }

    pub(super) fn post(payload: Payload<'a>) -> Self {
        Self {
            method: "POST",
            payload,
            output: None,
            runner: run,
        }
    }

    pub(super) fn put(payload: Payload<'a>) -> Self {
        Self {
            method: "PUT",
            ..Self::post(payload)
        }
    }

    pub(super) fn delete() -> Self {
        Self {
            method: "DELETE",
            ..Self::get()
        }
    }

    fn bytes_in(&self, response: &Response) -> u64 {
        match self.output {
            Some(path) => std::fs::metadata(path).map_or(0, |meta| meta.len()),
            None => response.body.len() as u64,
        }
    }
}

struct Sent<'a> {
    call: Call<'a>,
    url: &'a str,
    target: Option<WebTarget>,
    rule: Option<String>,
    started: Instant,
}

impl Fetch {
    pub(super) fn send(&self, call: Call<'_>, url: &str, config: String) -> Result<Response> {
        #[cfg(feature = "testing")]
        if let Some(answered) = self.faked_call(&call, url) {
            return answered;
        }
        let started = Instant::now();
        let (target, Ruling { decision, rule }) = egress::rule_url(self.purpose, call.method, url);
        let sent = Sent {
            call,
            url,
            target,
            rule,
            started,
        };
        let proxy = match chosen_proxy(decision, self.socks5.as_deref()) {
            Ok(proxy) => proxy,
            Err(reason) => {
                let refused = Err(anyhow!("{BLOCKED}: {reason}"));
                self.report(sent, Route::Blocked, url, &refused, false);
                return refused;
            }
        };
        match egress::gateway() {
            Some(gateway) => self.carried(gateway, sent, config),
            None => self.direct(sent, proxy, config),
        }
    }

    fn direct(
        &self,
        sent: Sent<'_>,
        proxy: Option<String>,
        mut config: String,
    ) -> Result<Response> {
        if let Some(proxy) = &proxy {
            config.push_str(&proxy_lines(proxy));
        }
        let url = sent.url;
        let outcome = self
            .pinned(url, config)
            .and_then(|c| self.ran(&sent.call, c));
        let route = proxy.map_or(Route::Direct, |_| Route::Proxy);
        self.report(sent, route, url, &outcome, false);
        outcome
    }

    fn carried(&self, gateway: &Gateway, sent: Sent<'_>, mut config: String) -> Result<Response> {
        let username = Gateway::username(self.purpose, self.public_only, self.socks5.is_some());
        config.push_str(&gateway_lines(gateway, &username));
        let outcome = self.ran(&sent.call, config);
        let url = sent.url;
        self.report(sent, Route::Proxy, url, &outcome, true);
        outcome
    }

    fn ran(&self, call: &Call<'_>, config: String) -> Result<Response> {
        (call.runner)(config, self.held_limit())
    }

    fn pinned(&self, url: &str, mut config: String) -> Result<String> {
        if self.public_only {
            config.push_str(&public_resolve_line(url)?);
        }
        Ok(config)
    }

    fn report(
        &self,
        sent: Sent<'_>,
        route: Route,
        url: &str,
        outcome: &Result<Response>,
        carried: bool,
    ) {
        let (host, port) = sent
            .target
            .map_or((String::new(), 0), |target| (target.host, target.port));
        let delivered = route != Route::Blocked;
        egress::record(Exchange {
            purpose: self.purpose,
            method: sent.call.method,
            status: outcome.as_ref().ok().map(|response| response.status),
            bytes_in: outcome
                .as_ref()
                .map_or(0, |response| sent.call.bytes_in(response)),
            bytes_out: if delivered { sent.call.payload.size() } else { 0 },
            duration_ms: u64::try_from(sent.started.elapsed().as_millis()).unwrap_or(u64::MAX),
            error: outcome
                .as_ref()
                .err()
                .map(|error| scrubbed(&format!("{error:#}"), url, &host)),
            rule: sent.rule,
            carried,
            route,
            host,
            port,
        });
    }
}

pub(super) fn chosen_proxy(
    decision: Decision,
    own: Option<&str>,
) -> Result<Option<String>, String> {
    match decision {
        Decision::Block(reason) => Err(reason),
        Decision::Proxy(proxy) => bare_proxy(&proxy)
            .map(Some)
            .ok_or_else(|| "the network policy named an empty proxy".to_string()),
        Decision::Direct => Ok(own.map(str::to_string)),
    }
}
