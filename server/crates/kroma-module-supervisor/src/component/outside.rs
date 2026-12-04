//! The two ways out every component has: `net.fetch`, which takes the same route
//! as any module's call, and the host API, reached with a token it never holds.

use std::path::Path;
use std::sync::Arc;

use anyhow::Context;
use kroma_http::address::WebTarget;
use kroma_http::egress::{Gateway, BLOCKED};
use kroma_http::{loopback, Fetch, Loopback, PeerKey};
use kroma_module_host::{NetworkAction, NetworkAsk, NetworkFlow, NetworkPolicy, NetworkRoute};
use kroma_wasm_host::{FetchRequest, Header, NetPolicy, Preopen, Request, Response, Verdict};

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
    fn journal_refusal(&self, request: &FetchRequest, host: &str, port: u16, rule: Option<String>, reason: &str) {
        self.network.record_flows(
            &self.module,
            vec![NetworkFlow {
                purpose: request.purpose.clone(),
                method: request.method.clone(),
                host: host.to_string(),
                port,
                route: NetworkRoute::Blocked,
                status: None,
                bytes_in: 0,
                bytes_out: 0,
                duration_ms: 0,
                error: Some(reason.to_string()),
                rule,
                carried: false,
            }],
        );
    }

    fn annotate<T: Answered>(&self, request: &FetchRequest, target: &WebTarget, outcome: &anyhow::Result<T>) {
        self.network.record_flows(
            &self.module,
            vec![NetworkFlow {
                purpose: request.purpose.clone(),
                method: request.method.clone(),
                host: target.host.clone(),
                port: target.port,
                route: NetworkRoute::Direct,
                status: outcome.as_ref().ok().and_then(Answered::status),
                bytes_in: 0,
                bytes_out: 0,
                duration_ms: 0,
                error: outcome.as_ref().err().map(|error| format!("{error:#}")),
                rule: None,
                carried: true,
            }],
        );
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
    fn refusal(&self, request: &FetchRequest, target: &kroma_http::address::WebTarget) -> Option<String> {
        let answer = self.network.decide(
            &self.module,
            &NetworkAsk {
                purpose: request.purpose.clone(),
                method: request.method.clone(),
                host: target.host.clone(),
                port: target.port,
                https: target.https,
                sealed: request.sealed,
            },
        );
        if answer.action == NetworkAction::Block {
            let reason = answer.reason.unwrap_or_else(|| "refused by the core".to_string());
            self.journal_refusal(request, &target.host, target.port, answer.rule, &reason);
            return Some(format!("{BLOCKED}: {reason}"));
        }
        self.no_network.then(|| {
            format!("{BLOCKED}: a contained module that declares no permissions has no network")
        })
    }

    fn bad_header(&self, request: &FetchRequest, target: &WebTarget) -> Option<String> {
        let name = first_bad_header(request)?;
        let reason = format!("header name {name:?} is not an HTTP field name");
        self.journal_refusal(request, &target.host, target.port, None, &reason);
        Some(format!("{BLOCKED}: {reason}"))
    }

    fn refused(&self, request: &FetchRequest, target: &WebTarget) -> Option<String> {
        self.bad_header(request, target).or_else(|| self.refusal(request, target))
    }

    fn allowed(&self, request: &FetchRequest) -> Result<WebTarget, String> {
        let Some(target) = kroma_http::address::web_target(&request.url) else {
            return Err(format!("{BLOCKED}: not a plain http or https URL"));
        };
        match self.refused(request, &target) {
            Some(reason) => Err(reason),
            None => Ok(target),
        }
    }

    fn fetch_with(&self, request: &FetchRequest, fetch: Fetch) -> Verdict {
        let target = match self.allowed(request) {
            Ok(target) => target,
            Err(reason) => return Verdict::Block(reason),
        };
        let username = Gateway::username(&request.purpose, request.public_only, request.sealed);
        let outcome = fetch.carry(&self.gateway, &username, &request.method, &request.url, &request.body);
        self.annotate(request, &target, &outcome);
        match outcome {
            Ok(response) => Verdict::Allow(response_of(response)),
            Err(error) => Verdict::Block(format!("{error:#}")),
        }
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
        let username = Gateway::username(&request.purpose, request.public_only, request.sealed);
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
            &username,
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
    fn fetch(&self, request: &FetchRequest) -> Verdict {
        self.fetch_with(request, Self::carried(request))
    }

    fn fetch_pinned(&self, request: &FetchRequest, key: &str) -> Verdict {
        match key.parse::<PeerKey>() {
            Ok(key) => self.fetch_with(request, Self::carried(request).pin_key(key)),
            Err(error) => Verdict::Block(format!("{BLOCKED}: {error:#}")),
        }
    }

    fn peer_key(&self, request: &FetchRequest) -> Result<String, String> {
        let target = self.allowed(request)?;
        let username = Gateway::username(&request.purpose, request.public_only, request.sealed);
        let outcome = Self::carried(request).carry_peer_key(&self.gateway, &username, &request.url);
        self.annotate(request, &target, &outcome);
        outcome
            .map(|key| key.to_string())
            .map_err(|error| format!("{error:#}"))
    }

    fn download(&self, request: &FetchRequest, destination: &str) -> Verdict {
        let Some(target) = kroma_http::address::web_target(&request.url) else {
            return Verdict::Block(format!("{BLOCKED}: not a plain http or https URL"));
        };
        let path = Path::new(destination);
        if !self.holds_for_writing(path) {
            return Verdict::Block(format!("{destination} is not in a folder this module may write"));
        }
        if let Some(reason) = self.refused(request, &target) {
            return Verdict::Block(reason);
        }
        let outcome = self.download_into(request, path);
        self.annotate(request, &target, &outcome);
        match outcome {
            Ok(response) => Verdict::Allow(response_of(response)),
            Err(error) => Verdict::Block(format!("{error:#}")),
        }
    }

    fn host_api(&self, request: &Request) -> Result<Response, String> {
        let to_core = request.path.starts_with(HOST_API_PREFIX);
        if !to_core && !request.path.starts_with(PEER_PREFIX) {
            return Err(format!("{} is not the host's to answer", request.path));
        }
        let mut call = Loopback::new().max_time(CALL_MAX_TIME_SECS);
        let mut content_type = "application/octet-stream".to_string();
        for (name, value) in header_pairs(&request.headers) {
            if name.eq_ignore_ascii_case("content-type") {
                content_type = value.to_string();
            } else if !(to_core && name.eq_ignore_ascii_case(AUTHORIZATION)) {
                call = call.header(name, value);
            }
        }
        if to_core {
            call = call.header(AUTHORIZATION, format!("Bearer {}", self.token));
        }
        let url = format!("{}{}", loopback::unix_url(&self.host_socket), request.path);
        let answered = if request.method == "GET" {
            call.get(&url)
        } else {
            call.post_bytes(&url, &content_type, &request.body)
        };
        answered.map(response_of).map_err(|error| format!("{error:#}"))
    }
}

