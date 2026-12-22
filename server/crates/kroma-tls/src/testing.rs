//! A certificate authority on nobody's network, that checks an address the way
//! a real one does before it signs for it.

use std::net::IpAddr;
use std::sync::{Arc, Mutex};

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use kroma_http::fake::Received;
use kroma_http::{Response, fake};
use rcgen::{
    BasicConstraints, CertificateParams, CertificateSigningRequestParams, IsCa, Issuer, KeyPair,
};
use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::pki_types::pem::PemObject;
use rustls::pki_types::{CertificateDer, ServerName, UnixTime};
use rustls::{
    ClientConfig, ClientConnection, Connection, DigitallySignedStruct, RootCertStore, ServerConfig,
    ServerConnection, SignatureScheme,
};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};

use crate::shown::{Shown, Side};
use crate::{ensure_self_signed, install_crypto_provider};

const TOKEN: &str = "a-token";
const ACME_IDENTIFIER: &[u8] = &[0x2b, 0x06, 0x01, 0x05, 0x05, 0x07, 0x01, 0x1f];

pub(crate) struct FakeAuthority {
    pub(crate) origin: String,
    state: Arc<Mutex<State>>,
}

struct State {
    shown: Arc<Shown>,
    signer: Issuer<'static, KeyPair>,
    root: CertificateDer<'static>,
    asked: Vec<String>,
    accounts: usize,
    forgets: bool,
    unreachable: bool,
    thumbprint: String,
    ip: Option<String>,
    checked: Option<bool>,
    chain: Option<String>,
}

pub(crate) fn own_certificate(folder: &std::path::Path) -> Arc<Shown> {
    install_crypto_provider();
    let own = ensure_self_signed(folder, &[]).expect("a self-signed certificate");
    let read = |path| std::fs::read(path).expect("a certificate file");
    Arc::new(Shown::new(&read(own.cert_pem), &read(own.key_pem)).expect("its own certificate"))
}

impl FakeAuthority {
    pub(crate) fn checking(name: &str, shown: Arc<Shown>) -> Self {
        let origin = format!("https://{name}.authority.test");
        let key = KeyPair::generate().expect("a key");
        let mut params = CertificateParams::new(vec!["authority.test".into()]).expect("params");
        params.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
        let root = params.self_signed(&key).expect("a root").der().clone();
        let state = Arc::new(Mutex::new(State {
            shown,
            signer: Issuer::new(params, key),
            root,
            asked: Vec::new(),
            accounts: 0,
            forgets: false,
            unreachable: false,
            thumbprint: String::new(),
            ip: None,
            checked: None,
            chain: None,
        }));
        let (at, answering) = (origin.clone(), state.clone());
        fake::serve(
            &origin,
            Arc::new(move |received| {
                let mut state = answering.lock().expect("the authority");
                state
                    .answer(&at, received)
                    .with_header("replay-nonce", "a-nonce")
            }),
        );
        Self { origin, state }
    }

    pub(crate) fn directory(&self) -> String {
        format!("{}/directory", self.origin)
    }

    pub(crate) fn orders(&self) -> usize {
        let state = self.state.lock().expect("the authority");
        state.asked.iter().filter(|path| *path == "/order").count()
    }

    pub(crate) fn accounts(&self) -> usize {
        self.state.lock().expect("the authority").accounts
    }

    pub(crate) fn forget_accounts(&self) {
        self.state.lock().expect("the authority").forgets = true;
    }

    pub(crate) fn reach(&self, reaches: bool) {
        self.state.lock().expect("the authority").unreachable = !reaches;
    }

    pub(crate) fn trusted(&self) -> RootCertStore {
        let mut roots = RootCertStore::empty();
        let root = self.state.lock().expect("the authority").root.clone();
        roots.add(root).expect("a trusted root");
        roots
    }
}

impl Drop for FakeAuthority {
    fn drop(&mut self) {
        fake::stop(&self.origin);
    }
}

impl State {
    fn answer(&mut self, at: &str, received: &Received) -> Response {
        let path = received.path().to_string();
        self.asked.push(path.clone());
        match path.as_str() {
            "/directory" => json!({
                "newNonce": format!("{at}/nonce"),
                "newAccount": format!("{at}/account"),
                "newOrder": format!("{at}/order"),
                "meta": { "profiles": { "shortlived": "about six days" } },
            })
            .into(),
            "/nonce" => Response::new(204, ""),
            "/account" => self.registers(at, received),
            "/order" if std::mem::take(&mut self.forgets) => refused("accountDoesNotExist"),
            "/order" => self.opens(at, received),
            "/orders/1" => self.order(at),
            "/authorizations/1" => self.authorization(at),
            "/challenges/1" => self.checks(at),
            "/finalize/1" => self.signs(at, received),
            "/certificate/1" => self.chain.clone().unwrap_or_default().into(),
            _ => Response::new(404, ""),
        }
    }

    fn registers(&mut self, at: &str, received: &Received) -> Response {
        self.accounts += 1;
        let jwk = &protected(received)["jwk"];
        let canonical = format!(
            r#"{{"crv":{},"kty":{},"x":{},"y":{}}}"#,
            jwk["crv"], jwk["kty"], jwk["x"], jwk["y"]
        );
        self.thumbprint = URL_SAFE_NO_PAD.encode(Sha256::digest(canonical));
        Response::new(201, json!({ "status": "valid" }).to_string())
            .with_header("location", &format!("{at}/accounts/{}", self.accounts))
    }

    fn opens(&mut self, at: &str, received: &Received) -> Response {
        let order = payload(received);
        assert_eq!(order["profile"], "shortlived");
        assert_eq!(order["identifiers"][0]["type"], "ip");
        self.ip = order["identifiers"][0]["value"].as_str().map(Into::into);
        self.checked = None;
        self.chain = None;
        let mut opened = self.order(at);
        opened.status = 201;
        opened.with_header("location", &format!("{at}/orders/1"))
    }

    fn order(&self, at: &str) -> Response {
        let status = match (self.checked, &self.chain) {
            (_, Some(_)) => "valid",
            (Some(true), None) => "ready",
            (Some(false), None) => "invalid",
            (None, None) => "pending",
        };
        json!({
            "status": status,
            "identifiers": [{ "type": "ip", "value": self.ip }],
            "authorizations": [format!("{at}/authorizations/1")],
            "finalize": format!("{at}/finalize/1"),
            "certificate": self.chain.as_ref().map(|_| format!("{at}/certificate/1")),
        })
        .into()
    }

    fn authorization(&self, at: &str) -> Response {
        let status = match self.checked {
            None => "pending",
            Some(true) => "valid",
            Some(false) => "invalid",
        };
        json!({
            "status": status,
            "identifier": { "type": "ip", "value": self.ip },
            "challenges": [self.challenge(at)],
        })
        .into()
    }

    fn challenge(&self, at: &str) -> Value {
        let mut challenge = json!({
            "type": "tls-alpn-01",
            "status": "pending",
            "url": format!("{at}/challenges/1"),
            "token": TOKEN,
        });
        if self.checked == Some(false) {
            challenge["error"] = json!({
                "type": "urn:ietf:params:acme:error:connection",
                "detail": "Timeout during connect (likely firewall problem)",
            });
        }
        challenge
    }

    fn checks(&mut self, at: &str) -> Response {
        let expected = Sha256::digest(format!("{TOKEN}.{}", self.thumbprint));
        let answer = shown_to(&self.shown, Side::Internet, &[b"acme-tls/1"]);
        let answered = answer.is_some_and(|certificate| {
            contains(&certificate, ACME_IDENTIFIER) && contains(&certificate, &expected)
        });
        self.checked = Some(answered && !self.unreachable);
        self.challenge(at).into()
    }

    fn signs(&mut self, at: &str, received: &Received) -> Response {
        let order = payload(received);
        let csr = URL_SAFE_NO_PAD
            .decode(order["csr"].as_str().expect("a signing request"))
            .expect("base64");
        let request =
            CertificateSigningRequestParams::from_der(&csr.into()).expect("a signing request");
        let signed = request.signed_by(&self.signer).expect("a certificate");
        self.chain = Some(signed.pem());
        self.order(at)
    }
}

fn refused(kind: &str) -> Response {
    let problem = json!({ "type": format!("urn:ietf:params:acme:error:{kind}"), "status": 400 });
    Response::new(400, problem.to_string())
}

fn part(received: &Received, name: &str) -> Value {
    let signed: Value = received.json();
    let part = signed[name].as_str().expect("a signed part");
    serde_json::from_slice(&URL_SAFE_NO_PAD.decode(part).expect("base64")).expect("json")
}

fn protected(received: &Received) -> Value {
    part(received, "protected")
}

fn payload(received: &Received) -> Value {
    part(received, "payload")
}

fn contains(haystack: &[u8], needle: &[u8]) -> bool {
    haystack.windows(needle.len()).any(|part| part == needle)
}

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
