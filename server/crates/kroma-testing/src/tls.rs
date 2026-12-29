//! A device on the house's network that shows a certificate nobody signed.

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::Arc;
use std::thread::JoinHandle;

use base64::Engine;
use rcgen::PublicKeyData;
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer};
use rustls::{ServerConfig, ServerConnection, StreamOwned};
use sha2::{Digest, Sha256};

/// A server on loopback that answers HTTPS with a fresh self-signed
/// certificate, the way a Hue bridge or a NAS does, and a `200` to whatever
/// request reaches it.
pub struct TlsDevice {
    /// `https://127.0.0.1:<port>/api`.
    pub url: String,
    /// Its certificate, in DER, for a client that is told to trust it.
    pub certificate: Vec<u8>,
    /// What its certificate's key hashes to, as curl pins it: `sha256//<base64>`.
    pub key: String,
    served: JoinHandle<Vec<Vec<u8>>>,
}

impl TlsDevice {
    /// Take `connections` connections and answer `ok` to each, then stop.
    pub fn serving(connections: usize) -> Self {
        Self::sending(b"ok", connections)
    }

    /// Like [`serving`](Self::serving), with `body` as the answer.
    pub fn sending(body: &[u8], connections: usize) -> Self {
        let head = format!("HTTP/1.1 200 OK\r\ncontent-length: {}\r\nconnection: close\r\n\r\n", body.len());
        let sent = [head.as_bytes(), body].concat();
        let pair = rcgen::KeyPair::generate().expect("a key pair");
        let cert = rcgen::CertificateParams::new(["001788fffe123456", "127.0.0.1"].map(String::from))
            .and_then(|params| params.self_signed(&pair))
            .expect("a self-signed certificate");
        let key = format!(
            "sha256//{}",
            base64::engine::general_purpose::STANDARD
                .encode(Sha256::digest(pair.subject_public_key_info()))
        );
        let certificate = cert.der().to_vec();
        let config = Arc::new(server_config(certificate.clone(), pair.serialize_der()));
        let listener = TcpListener::bind("127.0.0.1:0").expect("a loopback port");
        let url = format!(
            "https://{}/api",
            listener.local_addr().expect("its address")
        );
        let served = std::thread::spawn(move || {
            listener
                .incoming()
                .take(connections)
                .flatten()
                .map(|stream| answer(&config, stream, &sent))
                .collect()
        });
        Self { url, certificate, key, served }
    }

    /// What each connection sent before the device answered, in order: empty
    /// for one that ended before a request. Waits for the last connection.
    pub fn requests(self) -> Vec<Vec<u8>> {
        self.served.join().expect("the device's thread")
    }
}

fn server_config(cert: Vec<u8>, key: Vec<u8>) -> ServerConfig {
    ServerConfig::builder_with_provider(Arc::new(rustls::crypto::aws_lc_rs::default_provider()))
        .with_safe_default_protocol_versions()
        .and_then(|builder| {
            builder.with_no_client_auth().with_single_cert(
                vec![CertificateDer::from(cert)],
                PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(key)),
            )
        })
        .expect("a server configuration")
}

fn answer(config: &Arc<ServerConfig>, stream: TcpStream, sent: &[u8]) -> Vec<u8> {
    let connection = ServerConnection::new(Arc::clone(config)).expect("a server connection");
    let mut tls = StreamOwned::new(connection, stream);
    let mut received = Vec::new();
    let mut chunk = [0u8; 1024];
    while !received.ends_with(b"\r\n\r\n") {
        match tls.read(&mut chunk) {
            Ok(0) | Err(_) => return received,
            Ok(read) => received.extend_from_slice(&chunk[..read]),
        }
    }
    let _ = tls.write_all(sent);
    tls.conn.send_close_notify();
    let _ = tls.flush();
    received
}
