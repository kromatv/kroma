use std::io;
use std::net::SocketAddr;
use std::str::FromStr;
use std::time::Duration;

use anyhow::{Context, Error, Result};
use kroma_tunnel::tune;
use tokio::io::AsyncWriteExt;
use tokio::net::TcpStream;
use tokio::time::timeout;

use crate::carry::carry;
use crate::door::{late, MANNERS};
use crate::licence::Licence;
use crate::roll::Visitor;

/// A web server that shares the relay's port: whoever asks for `host` is passed
/// on to `at`. Written `<host>=<address>:<port>`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Beside {
    pub host: String,
    pub at: SocketAddr,
}

impl FromStr for Beside {
    type Err = Error;

    fn from_str(text: &str) -> Result<Self> {
        let (host, at) = text
            .trim()
            .split_once('=')
            .filter(|(host, _)| !host.is_empty())
            .with_context(|| format!("{text:?} is not <host>=<address>:<port>"))?;
        Ok(Self {
            host: host.to_ascii_lowercase(),
            at: at
                .parse()
                .with_context(|| format!("{at:?} is not an address and a port"))?,
        })
    }
}

impl Beside {
    pub(crate) fn is_called(&self, host: &str) -> bool {
        self.host.eq_ignore_ascii_case(host.trim_end_matches('.'))
    }

    /// Passes the visitor on, after a line that says who they are.
    pub(crate) async fn receive(&self, visitor: &Visitor) -> io::Result<()> {
        let mut stream = timeout(MANNERS, reach(self.at)).await.map_err(late)??;
        let line = proxy_line(visitor.from, visitor.stream.local_addr()?);
        stream.write_all(line.as_bytes()).await?;
        stream.write_all(&visitor.first).await?;
        carry(
            (&visitor.stream, Duration::MAX),
            &stream,
            &Licence::default(),
        )
        .await
    }
}

#[allow(
    clippy::disallowed_methods,
    reason = "whoever runs the relay wrote this address, and the relay has no egress gate"
)]
async fn reach(at: SocketAddr) -> io::Result<TcpStream> {
    let stream = TcpStream::connect(at).await?;
    tune(&stream)?;
    Ok(stream)
}

fn proxy_line(from: SocketAddr, to: SocketAddr) -> String {
    let (visitor, relay) = (from.ip().to_canonical(), to.ip().to_canonical());
    let family = if visitor.is_ipv4() { "TCP4" } else { "TCP6" };
    format!(
        "PROXY {family} {visitor} {relay} {} {}\r\n",
        from.port(),
        to.port()
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(text: &str) -> SocketAddr {
        text.parse().unwrap()
    }

    #[test]
    fn it_is_written_as_a_host_and_an_address() {
        let beside: Beside = " Demo.Example.org=127.0.0.1:8443".parse().unwrap();

        assert_eq!(beside.host, "demo.example.org");
        assert_eq!(beside.at, at("127.0.0.1:8443"));
    }

    #[test]
    fn what_is_wrong_with_it_is_named() {
        for (text, wrong) in [
            ("demo.example.org", "demo.example.org"),
            ("=127.0.0.1:8443", "=127.0.0.1:8443"),
            ("demo.example.org=8443", "8443"),
        ] {
            let told = text.parse::<Beside>().unwrap_err().to_string();

            assert!(told.contains(&format!("{wrong:?}")), "{told}");
        }
    }

    #[test]
    fn it_answers_to_its_own_host_however_it_is_spelled() {
        let beside: Beside = "demo.example.org=127.0.0.1:8443".parse().unwrap();

        assert!(beside.is_called("Demo.example.org."));
        assert!(!beside.is_called("example.org"));
        assert!(!beside.is_called("other.demo.example.org"));
        assert!(!beside.is_called(""));
    }

    #[test]
    fn the_line_names_the_visitor_and_the_door_they_came_through() {
        for (from, to, line) in [
            (
                "81.2.69.160:50000",
                "81.2.69.10:443",
                "PROXY TCP4 81.2.69.160 81.2.69.10 50000 443\r\n",
            ),
            (
                "[::ffff:81.2.69.160]:50000",
                "[::ffff:81.2.69.10]:443",
                "PROXY TCP4 81.2.69.160 81.2.69.10 50000 443\r\n",
            ),
            (
                "[2001:db8::7]:50000",
                "[2001:db8::1]:443",
                "PROXY TCP6 2001:db8::7 2001:db8::1 50000 443\r\n",
            ),
        ] {
            assert_eq!(proxy_line(at(from), at(to)), line);
        }
    }
}
