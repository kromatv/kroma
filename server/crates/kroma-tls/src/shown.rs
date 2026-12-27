//! Which certificate a connection is shown.

use std::sync::{Arc, PoisonError, RwLock};

use anyhow::{Context, Result};
use rustls::ServerConfig;
use rustls::crypto::aws_lc_rs::default_provider;
use rustls::crypto::aws_lc_rs::sign::any_supported_type;
use rustls::pki_types::pem::PemObject;
use rustls::pki_types::{CertificateDer, PrivateKeyDer};
use rustls::server::{ClientHello, ResolvesServerCert};
use rustls::sign::CertifiedKey;

/// The protocol a certificate authority speaks, and nobody else, when it checks
/// that this server answers at the address it asks a certificate for (RFC 8737).
const CHALLENGE_ALPN: &[u8] = b"acme-tls/1";

/// The certificates a listener holds: its own, for the house, the one signed
/// for the internet while there is one, and the one that answers the authority
/// during a check.
#[derive(Debug)]
pub struct Shown {
    own: Option<Arc<CertifiedKey>>,
    signed: RwLock<Option<Arc<CertifiedKey>>>,
    challenge: RwLock<Option<Arc<CertifiedKey>>>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Side {
    House,
    Internet,
}

#[derive(Debug)]
struct Facing {
    shown: Arc<Shown>,
    side: Side,
}

impl Shown {
    /// Hold `cert_pem` and `key_pem` as this server's own certificate.
    pub fn new(cert_pem: &[u8], key_pem: &[u8]) -> Result<Self> {
        Ok(Self {
            own: Some(certified(cert_pem, key_pem)?),
            signed: RwLock::default(),
            challenge: RwLock::default(),
        })
    }

    /// Hold no certificate until one is signed, and take no session meanwhile:
    /// nobody reached by name could check a certificate of this server's own.
    pub fn nothing_yet() -> Self {
        Self {
            own: None,
            signed: RwLock::default(),
            challenge: RwLock::default(),
        }
    }

    pub(crate) fn sign_with(&self, signed: Option<Arc<CertifiedKey>>) {
        *self.signed.write().unwrap_or_else(PoisonError::into_inner) = signed;
    }

    pub(crate) fn answer_with(&self, challenge: Option<Arc<CertifiedKey>>) {
        *self
            .challenge
            .write()
            .unwrap_or_else(PoisonError::into_inner) = challenge;
    }

    pub(crate) fn config(self: &Arc<Self>, side: Side) -> Result<Arc<ServerConfig>> {
        config_with(Facing {
            shown: self.clone(),
            side,
        })
    }

    /// What answers `hello`: the proof an authority came for, or the certificate
    /// of `side`.
    pub(crate) fn answer_to(&self, hello: &ClientHello<'_>, side: Side) -> Option<Arc<CertifiedKey>> {
        if is_a_check(hello) {
            held(&self.challenge)
        } else {
            self.to(side)
        }
    }

    fn to(&self, side: Side) -> Option<Arc<CertifiedKey>> {
        let signed = match side {
            Side::House => None,
            Side::Internet => held(&self.signed),
        };
        signed.or_else(|| self.own.clone())
    }
}

impl ResolvesServerCert for Facing {
    fn resolve(&self, hello: ClientHello<'_>) -> Option<Arc<CertifiedKey>> {
        self.shown.answer_to(&hello, self.side)
    }
}

/// Whether an authority says `hello`, to check that this server answers there.
pub(crate) fn is_a_check(hello: &ClientHello<'_>) -> bool {
    hello
        .alpn()
        .is_some_and(|mut offered| offered.any(|protocol| protocol == CHALLENGE_ALPN))
}

/// The configuration of a listener whose certificates `resolver` chooses.
pub(crate) fn config_with(resolver: impl ResolvesServerCert + 'static) -> Result<Arc<ServerConfig>> {
    let mut config = ServerConfig::builder_with_provider(Arc::new(default_provider()))
        .with_safe_default_protocol_versions()?
        .with_no_client_auth()
        .with_cert_resolver(Arc::new(resolver));
    config.alpn_protocols = vec![
        b"h2".to_vec(),
        b"http/1.1".to_vec(),
        CHALLENGE_ALPN.to_vec(),
    ];
    Ok(Arc::new(config))
}

fn held(slot: &RwLock<Option<Arc<CertifiedKey>>>) -> Option<Arc<CertifiedKey>> {
    slot.read().unwrap_or_else(PoisonError::into_inner).clone()
}

pub(crate) fn certified(chain_pem: &[u8], key_pem: &[u8]) -> Result<Arc<CertifiedKey>> {
    let certified = paired(chain_pem, key_pem)?;
    certified
        .keys_match()
        .context("the certificate and its key do not match")?;
    Ok(certified)
}

pub(crate) fn paired(chain_pem: &[u8], key_pem: &[u8]) -> Result<Arc<CertifiedKey>> {
    let chain = CertificateDer::pem_slice_iter(chain_pem)
        .collect::<Result<Vec<_>, _>>()
        .context("the certificate is not PEM")?;
    let key = PrivateKeyDer::from_pem_slice(key_pem).context("the certificate's key is not PEM")?;
    anyhow::ensure!(
        !chain.is_empty(),
        "the certificate file holds no certificate"
    );
    Ok(Arc::new(CertifiedKey::new(
        chain,
        any_supported_type(&key)?,
    )))
}

#[cfg(test)]
mod tests {
    use super::certified;

    #[test]
    fn a_file_that_holds_a_key_and_no_certificate_is_refused() {
        let key = rcgen::KeyPair::generate().unwrap().serialize_pem();

        let refused = certified(key.as_bytes(), key.as_bytes()).unwrap_err();

        assert_eq!(refused.to_string(), "the certificate file holds no certificate");
    }
}
