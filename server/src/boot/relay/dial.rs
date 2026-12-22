use std::io;
use std::time::Instant;

use kroma_engine::services::relay::PURPOSE;
use kroma_http::address::WebTarget;
use kroma_http::egress::{self, Exchange, Outgoing};
use kroma_tunnel::Dial;
use tokio::net::TcpStream;

const METHOD: &str = "CONNECT";
const NO_PROXY: &str = "a relay is reached directly, and the rules send it another way";

/// Connects to a relay once the network rules have let it, and has the network
/// journal say so.
pub(super) struct ByTheRules;

impl Dial for ByTheRules {
    async fn dial(&self, address: &str) -> io::Result<TcpStream> {
        let started = Instant::now();
        let target = target(address)?;
        let (host, port) = (target.host.clone(), target.port);
        let ruling = egress::decide(&Outgoing {
            purpose: PURPOSE,
            method: METHOD,
            target,
        });
        let (mut exchange, refusal) =
            Exchange::direct_only(PURPOSE, METHOD, host, port, ruling, NO_PROXY);
        let dialled = match refusal {
            Some(refusal) => Err(io::Error::other(refusal)),
            None => connected(&exchange.host, port).await,
        };
        exchange.duration_ms = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
        exchange.error = dialled
            .as_ref()
            .err()
            .map(|why| egress::scrubbed(&why.to_string(), "", &exchange.host));
        egress::record(exchange);
        dialled
    }
}

#[allow(
    clippy::disallowed_methods,
    reason = "the network rules were asked, and a tunnel is no HTTP call"
)]
async fn connected(host: &str, port: u16) -> io::Result<TcpStream> {
    TcpStream::connect((host, port)).await
}

fn target(address: &str) -> io::Result<WebTarget> {
    kroma_http::address::web_target(&format!("https://{address}")).ok_or_else(|| {
        let why = format!("{address} is not the address of a relay");
        io::Error::new(io::ErrorKind::InvalidInput, why)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_relay_is_a_host_and_a_port() {
        let relay = target("eu1.kroma.test:8443").unwrap();
        let usual = target("203.0.113.7").unwrap();

        assert_eq!((relay.host.as_str(), relay.port), ("eu1.kroma.test", 8443));
        assert_eq!((usual.host.as_str(), usual.port), ("203.0.113.7", 443));
        assert!(target("someone@eu1.kroma.test:443").is_err());
        assert!(target("").is_err());
    }

    #[tokio::test]
    async fn a_relay_that_does_not_answer_is_an_error() {
        assert!(ByTheRules.dial("127.0.0.1:1").await.is_err());
    }
}
