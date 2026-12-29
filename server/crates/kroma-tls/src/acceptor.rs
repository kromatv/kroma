//! Which side of the router a connection comes from decides its certificate.

use std::net::SocketAddr;
use std::sync::Arc;

use axum_server::accept::{Accept, NoDelayAcceptor};
use axum_server::tls_rustls::{RustlsAcceptor, RustlsConfig};
use tokio::net::TcpStream;

use crate::shown::{Shown, Side};

/// Ends TLS with the certificate the caller can check: the self-signed one, by
/// which the devices of the house already know this server, for a private
/// address, and the signed one for the internet. What is written leaves at once.
#[derive(Clone)]
pub struct ByPeer {
    house: AtOnce,
    internet: AtOnce,
}

type AtOnce = RustlsAcceptor<NoDelayAcceptor>;

fn facing(shown: &Arc<Shown>, side: Side) -> anyhow::Result<AtOnce> {
    let config = RustlsConfig::from_config(shown.config(side)?);
    Ok(RustlsAcceptor::new(config).acceptor(NoDelayAcceptor))
}

impl ByPeer {
    pub fn new(shown: &Arc<Shown>) -> anyhow::Result<Self> {
        Ok(Self {
            house: facing(shown, Side::House)?,
            internet: facing(shown, Side::Internet)?,
        })
    }

    /// Show every caller the signed certificate, for a port that only the router
    /// leads to: a device of the house it leads out and back in seems to come
    /// from an address of the house, and still asked for the public one.
    pub fn signed_for_all(shown: &Arc<Shown>) -> anyhow::Result<Self> {
        let signed = facing(shown, Side::Internet)?;
        Ok(Self {
            house: signed.clone(),
            internet: signed,
        })
    }

    fn facing(&self, side: Side) -> &AtOnce {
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
    type Stream = <AtOnce as Accept<TcpStream, S>>::Stream;
    type Service = S;
    type Future = <AtOnce as Accept<TcpStream, S>>::Future;

    fn accept(&self, stream: TcpStream, service: S) -> Self::Future {
        self.facing(side_of(stream.peer_addr()))
            .accept(stream, service)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::shown::certified;
    use crate::testing::{own_certificate, shown_at, shown_to};

    #[tokio::test]
    async fn an_answer_is_not_held_back_for_the_one_before_it() {
        let folder = kroma_testing::temp_dir("at-once");
        let door = ByPeer::new(&own_certificate(folder.path())).unwrap();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let at = listener.local_addr().unwrap();
        let caller = tokio::task::spawn_blocking(move || shown_at(at));

        let (stream, _) = listener.accept().await.unwrap();
        let (stream, ()) = door.accept(stream, ()).await.unwrap();

        assert!(stream.get_ref().0.nodelay().unwrap());
        assert!(caller.await.unwrap().is_some());
    }

    async fn shown_through(door: impl Accept<TcpStream, ()>) -> Option<Vec<u8>> {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let at = listener.local_addr().unwrap();
        let caller = tokio::task::spawn_blocking(move || shown_at(at));
        let (stream, _) = listener.accept().await.unwrap();
        assert!(door.accept(stream, ()).await.is_ok());
        caller.await.unwrap()
    }

    #[tokio::test]
    async fn a_device_of_the_house_is_shown_the_self_signed_certificate() {
        let folder = kroma_testing::temp_dir("by-peer");
        let shown = own_certificate(folder.path());

        let seen = shown_through(ByPeer::new(&shown).unwrap()).await;

        assert!(seen.is_some());
        assert_eq!(seen, shown_to(&shown, Side::House, &[]));
    }

    #[tokio::test]
    async fn the_internet_and_every_caller_only_the_router_leads_are_shown_the_signed_one() {
        let folder = kroma_testing::temp_dir("signed-for-all");
        let shown = own_certificate(folder.path());
        let signed = rcgen::generate_simple_self_signed(["81.2.69.160".to_string()]).unwrap();
        let (chain, key) = (signed.cert.pem(), signed.signing_key.serialize_pem());
        shown.sign_with(Some(certified(chain.as_bytes(), key.as_bytes()).unwrap()));

        let internet = ByPeer::new(&shown).unwrap().facing(Side::Internet).clone();
        let seen = shown_through(internet).await;
        let seen_by_all = shown_through(ByPeer::signed_for_all(&shown).unwrap()).await;

        assert_eq!(seen, shown_to(&shown, Side::Internet, &[]));
        assert_eq!(seen_by_all, seen);
        assert_ne!(seen, shown_to(&shown, Side::House, &[]));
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
