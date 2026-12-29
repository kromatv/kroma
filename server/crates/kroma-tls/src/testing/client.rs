//! A client's side of the handshake.

use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpStream};
use std::sync::Arc;

use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::crypto::aws_lc_rs::default_provider;
use rustls::crypto::{CryptoProvider, SupportedKxGroup};
use rustls::pki_types::{CertificateDer, ServerName, UnixTime};
use rustls::{
    ClientConfig, ClientConnection, Connection, DigitallySignedStruct, HandshakeKind,
    RootCertStore, ServerConfig, ServerConnection, SignatureScheme,
};

use crate::shown::{Shown, Side};

/// The certificate a client offering `protocols` is shown on `side`.
pub(crate) fn shown_to(shown: &Arc<Shown>, side: Side, protocols: &[&[u8]]) -> Option<Vec<u8>> {
    let anywhere = IpAddr::from(Ipv4Addr::new(192, 0, 2, 1)).into();
    shown_by(shown.config(side).ok()?, anywhere, protocols)
}

/// The certificate a client that asks `server` for `name` is shown.
pub(crate) fn shown_by(
    server: Arc<ServerConfig>,
    name: ServerName<'static>,
    protocols: &[&[u8]],
) -> Option<Vec<u8>> {
    let mut client = believing(default_provider());
    client.alpn_protocols = protocols.iter().map(|protocol| protocol.to_vec()).collect();
    let client = handshake(server, client, name)?;
    Some(client.peer_certificates()?.first()?.to_vec())
}

/// The certificate a client that connects to `at` is shown.
#[allow(
    clippy::disallowed_methods,
    reason = "the listener is the test's own, on the loopback"
)]
pub(crate) fn shown_at(at: SocketAddr) -> Option<Vec<u8>> {
    let mut wire = TcpStream::connect(at).ok()?;
    let mut client =
        ClientConnection::new(Arc::new(believing(default_provider())), at.ip().into()).ok()?;
    client.complete_io(&mut wire).ok()?;
    Some(client.peer_certificates()?.first()?.to_vec())
}

/// Whether a client that trusts `roots` accepts this server as `host`, a name or
/// an address.
pub(crate) fn trusted_as(shown: &Arc<Shown>, host: &str, roots: RootCertStore) -> bool {
    let client = trusting(default_provider())
        .with_root_certificates(roots)
        .with_no_client_auth();
    let config = shown.config(Side::Internet).expect("a configuration");
    let host = ServerName::try_from(host.to_owned()).expect("a host");
    handshake(config, client, host).is_some()
}

/// How the handshake went of a client that knows `groups` and no other.
pub(crate) fn went_with(
    server: Arc<ServerConfig>,
    groups: &[&'static dyn SupportedKxGroup],
) -> Option<HandshakeKind> {
    let client = believing(CryptoProvider {
        kx_groups: groups.to_vec(),
        ..default_provider()
    });
    let anywhere = IpAddr::from(Ipv4Addr::new(192, 0, 2, 1)).into();
    handshake(server, client, anywhere)?.handshake_kind()
}

fn believing(provider: CryptoProvider) -> ClientConfig {
    trusting(provider)
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(AnyCertificate))
        .with_no_client_auth()
}

fn trusting(
    provider: CryptoProvider,
) -> rustls::ConfigBuilder<ClientConfig, rustls::WantsVerifier> {
    ClientConfig::builder_with_provider(Arc::new(provider))
        .with_safe_default_protocol_versions()
        .expect("protocol versions")
}

fn handshake(
    server: Arc<ServerConfig>,
    client: ClientConfig,
    name: ServerName<'static>,
) -> Option<Connection> {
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
        message: &[u8],
        certificate: &CertificateDer<'_>,
        signed: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        self.verify_tls12_signature(message, certificate, signed)
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        default_provider()
            .signature_verification_algorithms
            .supported_schemes()
    }
}
