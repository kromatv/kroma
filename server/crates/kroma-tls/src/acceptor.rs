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

/// Ends TLS with the certificate the internet can check, wherever the caller
/// seems to come from.
pub fn for_the_internet(shown: &Arc<Shown>) -> anyhow::Result<RustlsAcceptor> {
    facing(shown, Side::Internet)
}

fn facing(shown: &Arc<Shown>, side: Side) -> anyhow::Result<RustlsAcceptor> {
    let config = RustlsConfig::from_config(shown.config(side)?);
    Ok(RustlsAcceptor::new(config))
}

impl ByPeer {
    pub fn new(shown: &Arc<Shown>) -> anyhow::Result<Self> {
        Ok(Self {
            house: facing(shown, Side::House)?,
            internet: facing(shown, Side::Internet)?,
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
    use crate::testing::{own_certificate, shown_at, shown_to};

    #[tokio::test]
    async fn a_device_of_the_house_is_shown_the_self_signed_certificate() {
        let folder = kroma_testing::temp_dir("by-peer");
        let shown = own_certificate(folder.path());
        let expected = shown_to(&shown, Side::House, &[]).expect("a certificate");
        let door = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let at = door.local_addr().unwrap();
        let caller = tokio::task::spawn_blocking(move || shown_at(at));

        let (stream, _) = door.accept().await.unwrap();
        let accepted = ByPeer::new(&shown).unwrap().accept(stream, ()).await;

        assert!(accepted.is_ok());
        assert_eq!(caller.await.unwrap(), Some(expected));
    }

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
