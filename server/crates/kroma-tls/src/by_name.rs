//! The certificates of a server the internet reaches by two names.

use std::sync::Arc;

use axum_server::tls_rustls::{RustlsAcceptor, RustlsConfig};
use rustls::client::verify_server_name;
use rustls::pki_types::ServerName;
use rustls::server::{ClientHello, ParsedCertificate, ResolvesServerCert};
use rustls::sign::CertifiedKey;

use crate::shown::{Shown, Side, config_with, is_a_check};

/// What a server shows whoever a relay brings: the certificate of `domain`, the
/// one its owner attached, to those who ask for it by that name, and that of
/// `host` to everybody else.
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
        self.domain
            .answer_to(&hello, Side::Internet)
            .filter(fits)
            .or_else(|| self.host.answer_to(&hello, Side::Internet))
    }
}

fn is_for(shown: &CertifiedKey, name: &str) -> bool {
    let (Ok(certificate), Ok(name)) = (shown.end_entity_cert(), ServerName::try_from(name)) else {
        return false;
    };
    ParsedCertificate::try_from(certificate)
        .is_ok_and(|certificate| verify_server_name(&certificate, &name).is_ok())
}

#[cfg(test)]
mod tests;
