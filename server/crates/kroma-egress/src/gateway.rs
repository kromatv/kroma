//! Accepting callers, dialling what the policy allows, relaying the bytes and
//! reporting each connection.

use std::net::{IpAddr, SocketAddr};
use std::sync::Arc;
use std::time::{Duration, Instant};

use anyhow::anyhow;
use tokio::io::{AsyncRead, AsyncWrite};
use tokio::net::{TcpListener, TcpStream};

use kroma_http::address::is_public;

use crate::lan::{self, LocalNetwork};
use crate::protocol::{accept_credentials, answer_credentials, read_connect, reply, Reply};
use crate::{upstream, Flow, Host, Policy, Reach, Request, Route, Ruling, Upstream, Verdict};

const HANDSHAKE_BUDGET: Duration = Duration::from_secs(10);
const CONNECT_BUDGET: Duration = Duration::from_secs(15);
const RELAY_BUFFER: usize = 64 * 1024;

/// Serve callers on a TCP listener until it fails. Bind it to loopback only.
pub async fn serve_tcp(listener: TcpListener, policy: Arc<dyn Policy>) {
    loop {
        let Ok((stream, _)) = listener.accept().await else {
            return;
        };
        let _ = stream.set_nodelay(true);
        tokio::spawn(handle(stream, Arc::clone(&policy)));
    }
}

async fn handle<S>(mut stream: S, policy: Arc<dyn Policy>)
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    let Ok(Ok(Some(request))) =
        tokio::time::timeout(HANDSHAKE_BUDGET, negotiate(&mut stream, policy.as_ref())).await
    else {
        return;
    };
    let started = Instant::now();
    let Ruling { verdict, rule } = decide(Arc::clone(&policy), request.clone()).await;
    let served = serve(&mut stream, &request, verdict).await;
    policy.record(Flow {
        caller: request.caller,
        purpose: request.purpose,
        host: request.host.to_string(),
        port: request.port,
        route: served.route,
        bytes_up: served.bytes_up,
        bytes_down: served.bytes_down,
        duration: started.elapsed(),
        error: served.error,
        rule,
    });
}

async fn decide(policy: Arc<dyn Policy>, request: Request) -> Ruling {
    tokio::task::spawn_blocking(move || policy.decide(&request))
        .await
        .unwrap_or_else(|_| Verdict::Block("the policy failed".into()).into())
}

type Refusal = (Reply, String);

struct Served {
    route: Route,
    bytes_up: u64,
    bytes_down: u64,
    error: Option<String>,
}

impl Served {
    fn nothing(route: Route, error: Option<String>) -> Self {
        Self {
            route,
            bytes_up: 0,
            bytes_down: 0,
            error,
        }
    }
}

async fn serve<S>(stream: &mut S, request: &Request, verdict: Verdict) -> Served
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    let (route, dialled) = dial(request, verdict).await;
    match dialled {
        Ok(target) => relay(stream, target, route).await,
        Err((code, reason)) => {
            let _ = reply(stream, code).await;
            let route = match code {
                Reply::NotAllowed => Route::Blocked,
                _ => route,
            };
            Served::nothing(route, Some(reason))
        }
    }
}

async fn dial(request: &Request, verdict: Verdict) -> (Route, Result<TcpStream, Refusal>) {
    match verdict {
        Verdict::Block(reason) => (Route::Blocked, Err((Reply::NotAllowed, reason))),
        Verdict::Direct(reach) => (
            Route::Direct,
            dial_direct(&request.host, request.port, &reach).await,
        ),
        Verdict::Upstream(proxy) => (Route::Upstream, dial_upstream(&proxy, request).await),
    }
}

async fn dial_upstream(proxy: &Upstream, request: &Request) -> Result<TcpStream, Refusal> {
    tokio::time::timeout(
        CONNECT_BUDGET,
        upstream::connect(proxy, &request.host, request.port),
    )
    .await
    .unwrap_or_else(|_| Err(anyhow!("the upstream proxy did not answer in time")))
    .map_err(|e| (Reply::HostUnreachable, format!("{e:#}")))
}

async fn relay<S>(stream: &mut S, mut target: TcpStream, route: Route) -> Served
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    if reply(stream, Reply::Succeeded).await.is_err() {
        return Served::nothing(route, None);
    }
    let copied =
        tokio::io::copy_bidirectional_with_sizes(stream, &mut target, RELAY_BUFFER, RELAY_BUFFER);
    match copied.await {
        Ok((bytes_up, bytes_down)) => Served {
            route,
            bytes_up,
            bytes_down,
            error: None,
        },
        Err(e) => Served::nothing(route, Some(e.to_string())),
    }
}

async fn negotiate<S>(stream: &mut S, policy: &dyn Policy) -> anyhow::Result<Option<Request>>
where
    S: AsyncRead + AsyncWrite + Unpin,
{
    let credentials = accept_credentials(stream).await?;
    let Some(caller) = policy.caller_of(&credentials.password) else {
        answer_credentials(stream, false).await?;
        return Ok(None);
    };
    answer_credentials(stream, true).await?;
    match read_connect(stream).await? {
        Ok((host, port)) => Ok(Some(Request {
            caller,
            purpose: credentials.username,
            host,
            port,
        })),
        Err(refusal) => {
            reply(stream, refusal).await?;
            Ok(None)
        }
    }
}

async fn dial_direct(host: &Host, port: u16, reach: &Reach) -> Result<TcpStream, Refusal> {
    let addrs = resolve(host, port).await?;
    Landing {
        host,
        port,
        reach,
        networks: lan::interface_networks(),
    }
    .check(&addrs)?;
    connect_first(host, addrs).await
}

async fn resolve(host: &Host, port: u16) -> Result<Vec<SocketAddr>, Refusal> {
    match host {
        Host::Ip(ip) => Ok(vec![SocketAddr::new(*ip, port)]),
        Host::Name(name) => tokio::net::lookup_host((name.as_str(), port))
            .await
            .map(Iterator::collect)
            .map_err(|e| (Reply::HostUnreachable, format!("resolve {name}: {e}"))),
    }
}

#[expect(
    clippy::disallowed_methods,
    reason = "the egress gateway dials once the policy routed this connection direct and every resolved address passed the guards"
)]
async fn connect_first(host: &Host, addrs: Vec<SocketAddr>) -> Result<TcpStream, Refusal> {
    let mut failure = format!("could not reach {host}");
    for addr in addrs {
        match tokio::time::timeout(CONNECT_BUDGET, TcpStream::connect(addr)).await {
            Ok(Ok(stream)) => {
                let _ = stream.set_nodelay(true);
                return Ok(stream);
            }
            Ok(Err(e)) => failure = format!("connect {addr}: {e}"),
            Err(_) => failure = format!("connect {addr}: timed out"),
        }
    }
    Err((Reply::ConnectionRefused, failure))
}

struct Landing<'a> {
    host: &'a Host,
    port: u16,
    reach: &'a Reach,
    networks: Vec<LocalNetwork>,
}

// Every resolved address is checked, not only the one dialled: a resolver
// answering one public and one private address is a rebinding attempt.
impl Landing<'_> {
    fn check(&self, addrs: &[SocketAddr]) -> Result<(), Refusal> {
        let host = self.host;
        if addrs.is_empty() {
            return Err((
                Reply::HostUnreachable,
                format!("{host} resolved to no address"),
            ));
        }
        match addrs.iter().find(|a| !self.admits(a.ip())) {
            Some(refused) => Err((
                Reply::NotAllowed,
                format!(
                    "{host} resolves to {}, which this caller may not reach",
                    refused.ip()
                ),
            )),
            None => Ok(()),
        }
    }

    fn admits(&self, ip: IpAddr) -> bool {
        let ip = ip.to_canonical();
        let own_listener = self.reach.own_ports.contains(&self.port)
            && lan::reaches_this_machine(ip, &self.networks);
        !lan::is_link_local(ip)
            && !lan::is_cloud_metadata(ip)
            && !own_listener
            && !self.rebinds(ip)
            && (self.reach.private_allowed || is_public(ip))
    }

    fn rebinds(&self, ip: IpAddr) -> bool {
        matches!(self.host, Host::Name(name) if !is_localhost(name)) && lan::is_this_host(ip)
    }
}

fn is_localhost(name: &str) -> bool {
    let name = name.trim_end_matches('.').to_ascii_lowercase();
    name == "localhost" || name.ends_with(".localhost")
}

#[cfg(test)]
mod tests;
