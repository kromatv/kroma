//! Which side of the router a connection comes from decides its certificate.

use std::net::SocketAddr;
use std::sync::Arc;

use axum_server::accept::Accept;
use axum_server::tls_rustls::{RustlsAcceptor, RustlsConfig};
use tokio::net::TcpStream;

use crate::shown::{Shown, Side};

/// Ends TLS with the certificate the caller can check: the self-signed one, by
/// which the devices of the house already know this server, for a private
/// address, and the signed one for the internet.
#[derive(Clone)]
pub struct ByPeer {
    house: RustlsAcceptor,
    internet: RustlsAcceptor,
}

impl ByPeer {
    pub fn new(shown: &Arc<Shown>) -> anyhow::Result<Self> {
        let facing = |side| -> anyhow::Result<RustlsAcceptor> {
            let config = RustlsConfig::from_config(shown.config(side)?);
            Ok(RustlsAcceptor::new(config))
        };
        Ok(Self {
            house: facing(Side::House)?,
            internet: facing(Side::Internet)?,
        })
    }

    fn facing(&self, side: Side) -> &RustlsAcceptor {
        match side {
            Side::House => &self.house,
            Side::Internet => &self.internet,
        }
    }
}

fn side_of(peer: std::io::Result<SocketAddr>) -> Side {
    match peer {
        Ok(peer) if kroma_http::address::is_public(peer.ip()) => Side::Internet,
        _ => Side::House,
    }
}

impl<S> Accept<TcpStream, S> for ByPeer {
    type Stream = <RustlsAcceptor as Accept<TcpStream, S>>::Stream;
    type Service = S;
    type Future = <RustlsAcceptor as Accept<TcpStream, S>>::Future;

    fn accept(&self, stream: TcpStream, service: S) -> Self::Future {
        self.facing(side_of(stream.peer_addr()))
            .accept(stream, service)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_caller_with_a_public_address_comes_from_the_internet() {
        let from = |peer: &str| side_of(Ok(peer.parse().unwrap()));

        assert_eq!(from("81.2.69.160:51000"), Side::Internet);
        assert_eq!(from("[2001:4860::8]:51000"), Side::Internet);
        assert_eq!(from("192.168.1.20:51000"), Side::House);
        assert_eq!(from("127.0.0.1:51000"), Side::House);
        assert_eq!(from("[::ffff:192.168.1.20]:51000"), Side::House);
        assert_eq!(side_of(Err(std::io::ErrorKind::Other.into())), Side::House);
    }
}
