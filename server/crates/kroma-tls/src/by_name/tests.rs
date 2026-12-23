use rustls::pki_types::ServerName;

use super::*;
use crate::shown::certified;
use crate::testing::shown_by;

const HOST: &str = "max.kroma.test";
const DOMAIN: &str = "films.example.ch";
const CHECK: &[&[u8]] = &[b"acme-tls/1"];

fn certificate(name: &str) -> Arc<CertifiedKey> {
    let signed = rcgen::generate_simple_self_signed([name.to_owned()]).unwrap();
    let key = signed.signing_key.serialize_pem();
    certified(signed.cert.pem().as_bytes(), key.as_bytes()).unwrap()
}

fn asked(shown: &ByName, name: &str, protocols: &[&[u8]]) -> Option<Vec<u8>> {
    let name = ServerName::try_from(name.to_owned()).unwrap();
    shown_by(config_with(shown.clone()).unwrap(), name, protocols)
}

fn der(certificate: &Arc<CertifiedKey>) -> Option<Vec<u8>> {
    Some(certificate.cert[0].to_vec())
}

#[test]
fn each_name_is_answered_with_its_own_certificate() {
    let (host, domain) = (certificate(HOST), certificate(DOMAIN));
    let shown = ByName::nothing_yet();
    shown.host.sign_with(Some(host.clone()));
    shown.domain.sign_with(Some(domain.clone()));

    assert_eq!(asked(&shown, DOMAIN, &[]), der(&domain));
    assert_eq!(asked(&shown, HOST, &[]), der(&host));
    assert_eq!(asked(&shown, "192.0.2.7", &[]), der(&host));
}

#[test]
fn a_domain_with_no_certificate_yet_is_answered_like_any_other_name() {
    let host = certificate(HOST);
    let shown = ByName::nothing_yet();
    let nothing = asked(&shown, DOMAIN, &[]);
    shown.host.sign_with(Some(host.clone()));

    assert_eq!(nothing, None);
    assert_eq!(asked(&shown, DOMAIN, &[]), der(&host));
}

#[test]
fn an_authority_is_answered_with_the_proof_for_the_name_it_checks() {
    let (host, domain) = (certificate(HOST), certificate(DOMAIN));
    let shown = ByName::nothing_yet();
    shown.host.sign_with(Some(certificate(HOST)));

    shown.host.answer_with(Some(host.clone()));
    let of_the_host = asked(&shown, HOST, CHECK);
    shown.host.answer_with(None);
    shown.domain.answer_with(Some(domain.clone()));

    assert_eq!(of_the_host, der(&host));
    assert_eq!(asked(&shown, DOMAIN, CHECK), der(&domain));
}
