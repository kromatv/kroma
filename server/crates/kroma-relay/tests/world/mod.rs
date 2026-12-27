//! A relay, a server connected to it, and visitors who trust that server.

#![allow(dead_code)]

use std::net::SocketAddr;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use kroma_pass::{Identity, Purpose};
use kroma_relay::{Config, Patience, Relay, Reporter};
use kroma_tunnel::{Connector, Dial, ServerName, Standing};
use rustls::crypto::{aws_lc_rs, CryptoProvider};
use rustls::pki_types::{CertificateDer, PrivateKeyDer};
use rustls::{ClientConfig, ClientConnection, RootCertStore, ServerConfig};
use serde_json::json;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};
use tokio::net::{TcpListener, TcpSocket, TcpStream};
use tokio::sync::{mpsc, oneshot, watch};
use tokio::task::JoinHandle;
use tokio::time::timeout;
use tokio_rustls::client::TlsStream;
use tokio_rustls::{TlsAcceptor, TlsConnector};

pub const NAME: &str = "eu1.example.net";
pub const ZONE: &str = "example.net";
pub const SOON: Duration = Duration::from_secs(8);
pub const PATIENCE: Patience = Patience {
    relieved: Duration::from_secs(60),
    alone: Duration::from_millis(100),
};

pub fn issuer() -> Identity {
    Identity::from_seed(&[1; 32]).unwrap()
}

pub fn relay_key() -> Identity {
    Identity::from_seed(&[2; 32]).unwrap()
}

fn provider() -> Arc<CryptoProvider> {
    Arc::new(aws_lc_rs::default_provider())
}

pub fn client(trusted: RootCertStore) -> Arc<ClientConfig> {
    let config = ClientConfig::builder_with_provider(provider())
        .with_safe_default_protocol_versions()
        .unwrap()
        .with_root_certificates(trusted)
        .with_no_client_auth();
    Arc::new(config)
}

/// How a visitor of `host` starts their TLS session.
pub fn first_words(host: &str) -> Vec<u8> {
    let host = host.to_owned().try_into().unwrap();
    let mut session = ClientConnection::new(client(RootCertStore::empty()), host).unwrap();
    let mut said = Vec::new();
    session.write_tls(&mut said).unwrap();
    said
}

pub fn now() -> u64 {
    let since = SystemTime::now().duration_since(UNIX_EPOCH).unwrap();
    since.as_secs()
}

pub fn pass(server: &Identity, change: serde_json::Value) -> String {
    let mut payload = json!({
        "lic": "one",
        "srv": server.public().to_string(),
        "iat": now(),
        "exp": now() + 3600,
        "bps": null,
    });
    let fields = payload.as_object_mut().unwrap();
    fields.extend(change.as_object().unwrap().clone());
    let payload = payload.to_string();
    let signature = issuer().sign(Purpose::Pass, &[payload.as_bytes()]);
    format!("v1.{}.{signature}", URL_SAFE_NO_PAD.encode(payload))
}

struct Straight;

impl Dial for Straight {
    async fn dial(&self, address: &str) -> std::io::Result<TcpStream> {
        TcpStream::connect(address).await
    }
}

pub struct Running {
    pub at: SocketAddr,
    stop: Option<oneshot::Sender<()>>,
    pub serving: JoinHandle<()>,
}

impl Running {
    pub fn stop(&mut self) {
        let _ = self.stop.take().unwrap().send(());
    }
}

/// Listens at `at`, beside whoever else does the same.
pub fn listener(at: SocketAddr) -> TcpListener {
    let socket = TcpSocket::new_v4().unwrap();
    socket.set_reuseaddr(true).unwrap();
    socket.set_reuseport(true).unwrap();
    socket.bind(at).unwrap();
    socket.listen(1024).unwrap()
}

pub async fn relay(change: impl FnOnce(&mut Config)) -> Running {
    let listener = listener(([127, 0, 0, 1], 0).into());
    let at = listener.local_addr().unwrap();
    let mut config = Config {
        listen: at,
        name: NAME.into(),
        zone: ZONE.into(),
        issuers: vec![issuer().public()],
        key_file: "unused".into(),
        reports: None,
        beside: Vec::new(),
        most: 1000,
        most_each: 1000,
        most_visitors: 1000,
        most_each_visitor: 1000,
    };
    change(&mut config);
    let (stop, stopped) = oneshot::channel::<()>();
    let until = async move {
        let _ = stopped.await;
    };
    let relay = Relay::new(&config, relay_key());
    if let Some(to) = config.reports {
        let reporter = Reporter::new(relay.clone(), to).unwrap();
        tokio::spawn(reporter.run(Duration::from_millis(20)));
    }
    Running {
        at,
        stop: Some(stop),
        serving: tokio::spawn(relay.serve(listener, (until, PATIENCE))),
    }
}

/// A server behind the relay: it ends TLS itself and sends back what it reads.
pub struct Server {
    pub host: String,
    pub pass: watch::Sender<String>,
    pub standing: watch::Receiver<Standing>,
    pub came_from: mpsc::UnboundedReceiver<SocketAddr>,
    certificate: CertificateDer<'static>,
}

pub fn identity(seed: u8) -> Arc<Identity> {
    Arc::new(Identity::from_seed(&[seed; 32]).unwrap())
}

/// What a server called `host` ends TLS with, and the certificate to trust it by.
pub fn certified(host: &str) -> (CertificateDer<'static>, TlsAcceptor) {
    let signed = rcgen::generate_simple_self_signed([host.to_owned()]).unwrap();
    let certificate = signed.cert.der().clone();
    let key = PrivateKeyDer::try_from(signed.signing_key.serialize_der()).unwrap();
    let config = ServerConfig::builder_with_provider(provider())
        .with_safe_default_protocol_versions()
        .unwrap()
        .with_no_client_auth()
        .with_single_cert(vec![certificate.clone()], key)
        .unwrap();
    (certificate, TlsAcceptor::from(Arc::new(config)))
}

pub async fn server(relay: SocketAddr, identity: Arc<Identity>, pass: String) -> Server {
    server_that(true, relay, (identity, pass)).await
}

/// A server that seals what it says to the relay, or an older one.
pub async fn server_that(
    seals: bool,
    relay: SocketAddr,
    (identity, pass): (Arc<Identity>, String),
) -> Server {
    let host = ServerName::of(&identity.public()).host(ZONE);
    let (certificate, acceptor) = certified(&host);
    let (visits, mut visitors) = mpsc::channel(16);
    let (pass, shown) = watch::channel(pass);
    let (stands, mut standing) = watch::channel(Standing::Off);
    let (tell, came_from) = mpsc::unbounded_channel();
    let connector = Connector {
        dial: Straight,
        relay: kroma_tunnel::Relay {
            name: NAME.into(),
            address: relay.to_string(),
            key: relay_key().public(),
            sealed: seals,
        },
        identity,
        pass: shown,
        visits,
        standing: stands,
    };
    tokio::spawn(connector.run());
    tokio::spawn(async move {
        while let Some(visit) = visitors.recv().await {
            let _ = tell.send(visit.from());
            tokio::spawn(answer(acceptor.clone(), visit));
        }
    });
    let settled = |standing: &Standing| !matches!(standing, Standing::Off | Standing::Dialling);
    timeout(SOON, standing.wait_for(settled))
        .await
        .unwrap()
        .unwrap();
    Server {
        host,
        pass,
        standing,
        came_from,
        certificate,
    }
}

/// Ends TLS on `visit` and sends back what it reads.
pub async fn answer<V: AsyncRead + AsyncWrite + Unpin>(acceptor: TlsAcceptor, visit: V) {
    let Ok(mut session) = acceptor.accept(visit).await else {
        return;
    };
    let mut bytes = vec![0; 64 * 1024];
    while let Ok(read) = session.read(&mut bytes).await {
        if read == 0 {
            let _ = session.shutdown().await;
            return;
        }
        if session.write_all(&bytes[..read]).await.is_err() || session.flush().await.is_err() {
            return;
        }
    }
}

impl Server {
    pub async fn visited(&self, relay: SocketAddr) -> std::io::Result<TlsStream<TcpStream>> {
        let stream = TcpStream::connect(relay).await?;
        self.visited_over(stream).await
    }

    /// A visitor from `127.0.0.<tail>`, when the server comes from `127.0.0.1`.
    pub async fn visited_from(
        &self,
        tail: u8,
        relay: SocketAddr,
    ) -> std::io::Result<TlsStream<TcpStream>> {
        let socket = TcpSocket::new_v4()?;
        socket.bind(([127, 0, 0, tail], 0).into())?;
        self.visited_over(socket.connect(relay).await?).await
    }

    pub async fn visited_over(&self, stream: TcpStream) -> std::io::Result<TlsStream<TcpStream>> {
        opened(stream, &self.host, &self.certificate).await
    }
}

/// A TLS session on `stream` with the server that holds `certificate`.
pub async fn opened(
    stream: TcpStream,
    host: &str,
    certificate: &CertificateDer<'static>,
) -> std::io::Result<TlsStream<TcpStream>> {
    let mut trusted = RootCertStore::empty();
    trusted.add(certificate.clone()).unwrap();
    let host = host.to_owned().try_into().unwrap();
    TlsConnector::from(client(trusted))
        .connect(host, stream)
        .await
}

pub async fn echoed(session: &mut TlsStream<TcpStream>, said: &[u8]) -> Vec<u8> {
    let (mut read, mut write) = tokio::io::split(session);
    let mut heard = vec![0; said.len()];
    let sending = async {
        write.write_all(said).await.unwrap();
        write.flush().await.unwrap();
    };
    let hearing = async { read.read_exact(&mut heard).await.unwrap() };
    timeout(SOON, async { tokio::join!(sending, hearing) })
        .await
        .unwrap();
    heard
}
