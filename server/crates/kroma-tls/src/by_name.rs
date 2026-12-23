//! The certificates of a server the internet reaches by two names.

use std::sync::Arc;

use axum_server::tls_rustls::{RustlsAcceptor, RustlsConfig};
use rustls::client::verify_server_name;
use rustls::pki_types::ServerName;
use rustls::server::{ClientHello, ParsedCertificate, ResolvesServerCert};
use rustls::sign::CertifiedKey;

use crate::shown::{Shown, Side, config_with, is_a_check};

/// What a server shows whoever a relay brings: the certificate of `domain`, the
/// one its owner attached, or that of `host`, to those who ask for it by that
/// name. Nobody else gets a session, whoever comes by a name it gave up included.
#[derive(Debug, Clone)]
pub struct ByName {
    pub host: Arc<Shown>,
    pub domain: Arc<Shown>,
}

impl ByName {
    /// Hold no certificate until one is signed.
    pub fn nothing_yet() -> Self {
        Self {
            host: Arc::new(Shown::nothing_yet()),
            domain: Arc::new(Shown::nothing_yet()),
        }
    }

    /// Ends TLS with the certificate of the name that is asked for, wherever the
    /// caller seems to come from.
    pub fn acceptor(&self) -> anyhow::Result<RustlsAcceptor> {
        let config = RustlsConfig::from_config(config_with(self.clone())?);
        Ok(RustlsAcceptor::new(config))
    }
}

impl ResolvesServerCert for ByName {
    fn resolve(&self, hello: ClientHello<'_>) -> Option<Arc<CertifiedKey>> {
        let fits = |shown: &Arc<CertifiedKey>| {
            is_a_check(&hello) || hello.server_name().is_some_and(|name| is_for(shown, name))
        };
        let named = |shown: &Shown| shown.answer_to(&hello, Side::Internet).filter(fits);
        named(&self.domain).or_else(|| named(&self.host))
    }
}

fn is_for(shown: &CertifiedKey, name: &str) -> bool {
    let checked = || {
        let certificate = ParsedCertificate::try_from(shown.end_entity_cert().ok()?).ok()?;
        verify_server_name(&certificate, &ServerName::try_from(name).ok()?).ok()
    };
    checked().is_some()
}

#[cfg(test)]
mod tests;
