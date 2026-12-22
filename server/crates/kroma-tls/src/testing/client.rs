//! A client's side of the handshake, with no socket in between.

use std::net::IpAddr;
use std::sync::Arc;

use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::pki_types::{CertificateDer, ServerName, UnixTime};
use rustls::{
    ClientConfig, ClientConnection, Connection, DigitallySignedStruct, RootCertStore, ServerConfig,
    ServerConnection, SignatureScheme,
};

use crate::shown::{Shown, Side};

/// The certificate a client offering `protocols` is shown on `side`.
pub(crate) fn shown_to(shown: &Arc<Shown>, side: Side, protocols: &[&[u8]]) -> Option<Vec<u8>> {
    let mut client = trusting()
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(AnyCertificate))
        .with_no_client_auth();
    client.alpn_protocols = protocols.iter().map(|protocol| protocol.to_vec()).collect();
    let client = handshake(shown.config(side).ok()?, client, [192, 0, 2, 1].into())?;
    Some(client.peer_certificates()?.first()?.to_vec())
}

/// Whether a client that trusts `roots` accepts this server as `ip`.
pub(crate) fn trusted_as(shown: &Arc<Shown>, ip: IpAddr, roots: RootCertStore) -> bool {
    let client = trusting()
        .with_root_certificates(roots)
        .with_no_client_auth();
    let config = shown.config(Side::Internet).expect("a configuration");
    handshake(config, client, ip).is_some()
}

fn trusting() -> rustls::ConfigBuilder<ClientConfig, rustls::WantsVerifier> {
    ClientConfig::builder_with_provider(Arc::new(rustls::crypto::aws_lc_rs::default_provider()))
        .with_safe_default_protocol_versions()
        .expect("protocol versions")
}

fn handshake(server: Arc<ServerConfig>, client: ClientConfig, ip: IpAddr) -> Option<Connection> {
    let name = ServerName::from(ip);
    let mut client = Connection::from(ClientConnection::new(Arc::new(client), name).ok()?);
    let mut server = Connection::from(ServerConnection::new(server).ok()?);
    for _ in 0..8 {
        relay(&mut client, &mut server)?;
        relay(&mut server, &mut client)?;
    }
    (!client.is_handshaking() && !server.is_handshaking()).then_some(client)
}

fn relay(from: &mut Connection, to: &mut Connection) -> Option<()> {
    let mut wire = Vec::new();
    while from.wants_write() {
        from.write_tls(&mut wire).ok()?;
    }
    let mut unread = wire.as_slice();
    while !unread.is_empty() {
        to.read_tls(&mut unread).ok()?;
        to.process_new_packets().ok()?;
    }
    Some(())
}

#[derive(Debug)]
struct AnyCertificate;

impl ServerCertVerifier for AnyCertificate {
    fn verify_server_cert(
        &self,
        _: &CertificateDer<'_>,
        _: &[CertificateDer<'_>],
        _: &ServerName<'_>,
        _: &[u8],
        _: UnixTime,
    ) -> Result<ServerCertVerified, rustls::Error> {
        Ok(ServerCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        _: &[u8],
        _: &CertificateDer<'_>,
        _: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        Ok(HandshakeSignatureValid::assertion())
    }

    fn verify_tls13_signature(
        &self,
        _: &[u8],
        _: &CertificateDer<'_>,
        _: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        Ok(HandshakeSignatureValid::assertion())
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        rustls::crypto::aws_lc_rs::default_provider()
            .signature_verification_algorithms
            .supported_schemes()
    }
}
