//! A certificate authority on nobody's network, that checks an address the way
//! a real one does before it signs for it.

mod client;

use std::sync::{Arc, Mutex};

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use kroma_http::fake::Received;
use kroma_http::{Response, fake};
use rcgen::{
    BasicConstraints, CertificateParams, CertificateSigningRequestParams, IsCa, Issuer, KeyPair,
};
use rustls::RootCertStore;
use rustls::pki_types::CertificateDer;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};

use crate::shown::{Shown, Side};
use crate::{ensure_self_signed, install_crypto_provider};

pub(crate) use client::{shown_at, shown_by, shown_to, trusted_as, went_with};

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
    remembers: bool,
    unreachable: bool,
    thumbprint: String,
    identifier: Value,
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
        let state = Arc::new(Mutex::new(State::new(shown)));
        let (at, answering) = (origin.clone(), state.clone());
        fake::serve(
            &origin,
            Arc::new(move |received| {
                assert!(
                    received.header("user-agent").is_some(),
                    "RFC 8555 asks for a user agent"
                );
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

    pub(crate) fn asked(&self, path: &str) -> usize {
        let state = self.state.lock().expect("the authority");
        state.asked.iter().filter(|asked| *asked == path).count()
    }

    pub(crate) fn accounts(&self) -> usize {
        self.state.lock().expect("the authority").accounts
    }

    pub(crate) fn forget_accounts(&self) {
        self.state.lock().expect("the authority").forgets = true;
    }

    pub(crate) fn remember_checks(&self) {
        self.state.lock().expect("the authority").remembers = true;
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
    fn new(shown: Arc<Shown>) -> Self {
        let key = KeyPair::generate().expect("a key");
        let mut params = CertificateParams::new(vec!["authority.test".into()]).expect("params");
        params.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
        let root = params.self_signed(&key).expect("a root").der().clone();
        Self {
            shown,
            signer: Issuer::new(params, key),
            root,
            asked: Vec::new(),
            accounts: 0,
            forgets: false,
            remembers: false,
            unreachable: false,
            thumbprint: String::new(),
            identifier: Value::Null,
            checked: None,
            chain: None,
        }
    }

    fn answer(&mut self, at: &str, received: &Received) -> Response {
        let path = received.path().to_string();
        self.asked.push(path.clone());
        match path.as_str() {
            "/directory" => directory(at),
            "/nonce" => Response::new(204, ""),
            "/account" => self.registers(at, received),
            "/order" => self.opens(at, received),
            _ => self.follows(at, received),
        }
    }

    fn follows(&mut self, at: &str, received: &Received) -> Response {
        match received.path() {
            "/orders/1" => self.order(at),
            "/authorizations/1" => self.authorization(at),
            "/challenges/1" => self.checks(at),
            "/finalize/1" => self.signs(at, received),
            _ => self.chain.clone().unwrap_or_default().into(),
        }
    }

    fn registers(&mut self, at: &str, received: &Received) -> Response {
        let asked = payload(received);
        assert!(asked["termsOfServiceAgreed"] == true && asked["onlyReturnExisting"] != true);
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
        if std::mem::take(&mut self.forgets) {
            return refused("accountDoesNotExist");
        }
        let order = payload(received);
        self.identifier = order["identifiers"][0].clone();
        let expected = match self.identifier["type"].as_str() {
            Some("ip") => json!("shortlived"),
            _ => Value::Null,
        };
        assert_eq!(order["profile"], expected);
        self.checked = self.remembers.then_some(true);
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
            "identifiers": [self.identifier],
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
            "identifier": self.identifier,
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
        let taken = self.challenge(at);
        self.checked = Some(answered && !self.unreachable);
        taken.into()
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

fn directory(at: &str) -> Response {
    json!({
        "newNonce": format!("{at}/nonce"),
        "newAccount": format!("{at}/account"),
        "newOrder": format!("{at}/order"),
        "meta": { "profiles": { "shortlived": "about six days" } },
    })
    .into()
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
