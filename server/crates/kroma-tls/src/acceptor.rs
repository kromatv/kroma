//! Which side of the router a connection comes from decides its certificate.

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

    fn facing(&self, stream: &TcpStream) -> &RustlsAcceptor {
        match stream.peer_addr() {
            Ok(peer) if kroma_http::address::is_public(peer.ip()) => &self.internet,
            _ => &self.house,
        }
    }
}

impl<S> Accept<TcpStream, S> for ByPeer {
    type Stream = <RustlsAcceptor as Accept<TcpStream, S>>::Stream;
    type Service = S;
    type Future = <RustlsAcceptor as Accept<TcpStream, S>>::Future;

    fn accept(&self, stream: TcpStream, service: S) -> Self::Future {
        self.facing(&stream).accept(stream, service)
    }
}
