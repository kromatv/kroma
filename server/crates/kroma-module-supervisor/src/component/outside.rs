//! The two ways out every component has: `net.fetch`, which takes the same route
//! as any module's call, and the host API, reached with a token it never holds.

use std::path::Path;
use std::sync::Arc;

use anyhow::Context;
use kroma_http::address::WebTarget;
use kroma_http::egress::{Gateway, BLOCKED};
use kroma_http::{loopback, Fetch, Loopback, PeerKey};
use kroma_module_host::{NetworkAction, NetworkAsk, NetworkFlow, NetworkPolicy, NetworkRoute};
use kroma_wasm_host::{FetchRequest, Header, NetPolicy, Preopen, Request, Response};

const HOST_API_PREFIX: &str = "/api/_host/";
const PEER_PREFIX: &str = "/api/module/";
const AUTHORIZATION: &str = "authorization";
const CALL_MAX_TIME_SECS: u32 = 300;

pub(super) struct Outside {
    pub(super) module: String,
    pub(super) token: String,
    pub(super) host_socket: std::path::PathBuf,
    pub(super) gateway: Gateway,
    pub(super) network: Arc<dyn NetworkPolicy>,
    pub(super) no_network: bool,
    pub(super) roots: Vec<Preopen>,
    pub(super) watch: crate::asked::Watch,
}

fn header_pairs(headers: &[Header]) -> impl Iterator<Item = (&str, &str)> {
    headers
        .iter()
        .map(|header| (header.name.as_str(), header.value.as_str()))
}

fn first_bad_header(request: &FetchRequest) -> Option<&str> {
    request
        .headers
        .iter()
        .map(|header| header.name.as_str())
        .find(|name| !kroma_http::is_field_name(name))
}

fn response_of(response: kroma_http::Response) -> Response {
    Response {
        status: response.status,
        headers: response
            .headers
            .into_iter()
            .map(|(name, value)| Header { name, value })
            .collect(),
        body: response.body,
    }
}

fn username(request: &FetchRequest) -> String {
    Gateway::username(&request.purpose, request.public_only, request.sealed)
}

trait Answered {
    fn status(&self) -> Option<u16>;
}

impl Answered for kroma_http::Response {
    fn status(&self) -> Option<u16> {
        Some(self.status)
    }
}

impl Answered for PeerKey {
    fn status(&self) -> Option<u16> {
        None
    }
}

impl Outside {
    fn journal(&self, request: &FetchRequest, target: &WebTarget, seen: NetworkFlow) {
        let flow = NetworkFlow {
            purpose: request.purpose.clone(),
            method: request.method.clone(),
            host: target.host.clone(),
            port: target.port,
            ..seen
        };
        self.network.record_flows(&self.module, vec![flow]);
    }

    fn block(
        &self,
        request: &FetchRequest,
        target: &WebTarget,
        (rule, reason): (Option<String>, String),
    ) -> String {
        let refusal = format!("{BLOCKED}: {reason}");
        let seen = NetworkFlow {
            route: NetworkRoute::Blocked,
            error: Some(reason),
            rule,
            ..NetworkFlow::default()
        };
        self.journal(request, target, seen);
        refusal
    }

    fn answered<T: Answered>(
        &self,
        request: &FetchRequest,
        target: &WebTarget,
        outcome: anyhow::Result<T>,
    ) -> Result<T, String> {
        let outcome = outcome.map_err(|error| format!("{error:#}"));
        let seen = NetworkFlow {
            status: outcome.as_ref().ok().and_then(Answered::status),
            error: outcome.as_ref().err().cloned(),
            carried: true,
            ..NetworkFlow::default()
        };
        self.journal(request, target, seen);
        outcome
    }

    fn carried(request: &FetchRequest) -> Fetch {
        let mut fetch = Fetch::new().max_time(request.max_time_secs);
        for (name, value) in header_pairs(&request.headers) {
            fetch = fetch.header(name, value);
        }
        if let Some(bytes) = request.max_bytes {
            fetch = fetch.max_bytes(bytes);
        }
        if let Some(hops) = request.max_redirects {
            fetch = fetch.max_redirects(hops);
        }
        if !request.follow_redirects || request.public_only {
            fetch = fetch.no_redirects();
        }
        if request.https_only {
            fetch = fetch.https_only();
        }
        if request.http2 {
            fetch = fetch.http2();
        }
        if let Some((user, password)) = &request.digest {
            fetch = fetch.digest(user, password.clone());
        }
        fetch
    }

    // Decided the way a fetch is, and journaled when it is refused.
    fn ruled(&self, request: &FetchRequest, target: &WebTarget) -> Result<(), String> {
        let ask = NetworkAsk {
            purpose: request.purpose.clone(),
            method: request.method.clone(),
            host: target.host.clone(),
            port: target.port,
            https: target.https,
            sealed: request.sealed,
        };
        let answer = self.network.decide(&self.module, &ask);
        if answer.action == NetworkAction::Block {
            let reason = answer.reason.unwrap_or_else(|| "refused by the core".to_string());
            return Err(self.block(request, target, (answer.rule, reason)));
        }
        if self.no_network {
            return Err(format!(
                "{BLOCKED}: a contained module that declares no permissions has no network"
            ));
        }
        Ok(())
    }

    fn allowed(&self, request: &FetchRequest) -> Result<WebTarget, String> {
        let target = kroma_http::address::web_target(&request.url)
            .ok_or_else(|| format!("{BLOCKED}: not a plain http or https URL"))?;
        if let Some(name) = first_bad_header(request) {
            let reason = format!("header name {name:?} is not an HTTP field name");
            return Err(self.block(request, &target, (None, reason)));
        }
        self.ruled(request, &target)?;
        Ok(target)
    }

    fn fetch_with(&self, request: &FetchRequest, fetch: Fetch) -> Result<Response, String> {
        let target = self.allowed(request)?;
        let outcome = fetch.carry(
            &self.gateway,
            &username(request),
            &request.method,
            &request.url,
            &request.body,
        );
        self.answered(request, &target, outcome).map(response_of)
    }

    fn holds_for_writing(&self, path: &Path) -> bool {
        let held = super::files::is_within(path, &self.roots, true);
        self.watch.file(&path.to_string_lossy(), true, held);
        held
    }

    fn download_into(
        &self,
        request: &FetchRequest,
        path: &Path,
    ) -> anyhow::Result<kroma_http::Response> {
        let scratch = self
            .host_socket
            .parent()
            .context("the host socket has no folder")?;
        let landing = tempfile::Builder::new()
            .prefix("kroma-download-")
            .tempfile_in(scratch)
            .context("make room for the download")?;
        let response = Self::carried(request).carry_download(
            &self.gateway,
            &username(request),
            &request.url,
            landing.path(),
        )?;
        let mut held = super::files::open_to_write(path, &self.roots)
            .with_context(|| format!("{} is not a file this module may write", path.display()))?;
        std::io::copy(&mut landing.reopen()?, &mut held).context("write the download")?;
        Ok(response)
    }
}

impl NetPolicy for Outside {
    fn fetch(&self, request: &FetchRequest) -> Result<Response, String> {
        self.fetch_with(request, Self::carried(request))
    }

    fn fetch_pinned(&self, request: &FetchRequest, key: &str) -> Result<Response, String> {
        let key = key
            .parse::<PeerKey>()
            .map_err(|error| format!("{BLOCKED}: {error:#}"))?;
        self.fetch_with(request, Self::carried(request).pin_key(key))
    }

    fn peer_key(&self, request: &FetchRequest) -> Result<String, String> {
        let target = self.allowed(request)?;
        let outcome =
            Self::carried(request).carry_peer_key(&self.gateway, &username(request), &request.url);
        self.answered(request, &target, outcome).map(|key| key.to_string())
    }

    fn download(&self, request: &FetchRequest, destination: &str) -> Result<Response, String> {
        let path = Path::new(destination);
        if !self.holds_for_writing(path) {
            return Err(format!("{destination} is not in a folder this module may write"));
        }
        let target = self.allowed(request)?;
        let outcome = self.download_into(request, path);
        self.answered(request, &target, outcome).map(response_of)
    }

    fn host_api(&self, request: &Request) -> Result<Response, String> {
        if ![HOST_API_PREFIX, PEER_PREFIX]
            .iter()
            .any(|prefix| request.path.starts_with(prefix))
        {
            return Err(format!("{} is not the host's to answer", request.path));
        }
        let mut call = Loopback::new().max_time(CALL_MAX_TIME_SECS);
        let mut content_type = "application/octet-stream".to_string();
        for (name, value) in header_pairs(&request.headers) {
            if name.eq_ignore_ascii_case("content-type") {
                content_type = value.to_string();
            } else if !name.eq_ignore_ascii_case(AUTHORIZATION) {
                call = call.header(name, value);
            }
        }
        call = call.header(AUTHORIZATION, format!("Bearer {}", self.token));
        let url = format!("{}{}", loopback::unix_url(&self.host_socket), request.path);
        let answered = if request.method == "GET" {
            call.get(&url)
        } else {
            call.post_bytes(&url, &content_type, &request.body)
        };
        answered.map(response_of).map_err(|error| format!("{error:#}"))
    }
}

#[cfg(test)]
mod tests;
