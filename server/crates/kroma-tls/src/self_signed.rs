//! The self-signed certificate the house sees.
//!
//! On a local network the browser refuses the Web Crypto API (`crypto.subtle`,
//! WebAuthn/passkeys) on a plain-HTTP origin that isn't `localhost`, so a phone
//! or a second machine hitting `http://192.168.x.y:4040` can't use those. Serving
//! HTTPS fixes that, but a LAN box has no public DNS name for Let's Encrypt. The
//! pragmatic answer is a self-signed cert: generated once, persisted under
//! `<data>/tls/`, covering the machine's LAN identities (localhost, hostname,
//! `<hostname>.local`, and the primary LAN IP). The user trusts it once per
//! device (or downloads it from `/api/tls/cert.pem`).
//!
//! The plain-HTTP listener keeps serving in parallel; HTTPS is additive and off
//! by default (the `httpsEnabled` setting / `KROMA_HTTPS` env).

use std::net::{IpAddr, SocketAddr};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};

use crate::private;

/// The certificate + key file paths inside `<data>/tls/`.
pub struct CertPaths {
    pub cert_pem: PathBuf,
    pub key_pem: PathBuf,
}

/// Return the persisted self-signed cert, generating (and writing) it the first
/// time. Regenerates if either file is missing so a half-written pair self-heals.
pub fn ensure_self_signed(tls_dir: &Path, extra_sans: &[String]) -> Result<CertPaths> {
    let cert_pem = tls_dir.join("cert.pem");
    let key_pem = tls_dir.join("key.pem");
    if cert_pem.is_file() && key_pem.is_file() {
        return Ok(CertPaths { cert_pem, key_pem });
    }

    std::fs::create_dir_all(tls_dir)
        .with_context(|| format!("failed to create TLS dir {}", tls_dir.display()))?;

    let (cert, key) = generate(extra_sans)?;
    std::fs::write(&cert_pem, cert.as_bytes())
        .with_context(|| format!("failed to write {}", cert_pem.display()))?;
    private::write(&key_pem, key.as_bytes())
        .with_context(|| format!("failed to write {}", key_pem.display()))?;

    tracing::info!(cert = %cert_pem.display(), "generated a self-signed TLS certificate");
    Ok(CertPaths { cert_pem, key_pem })
}

fn generate(extra_sans: &[String]) -> Result<(String, String)> {
    use rcgen::{CertificateParams, DistinguishedName, DnType, KeyPair};

    let mut params = CertificateParams::default();
    params.distinguished_name = {
        let mut dn = DistinguishedName::new();
        dn.push(DnType::CommonName, "KROMA");
        dn.push(DnType::OrganizationName, "KROMA");
        dn
    };
    // A wide, fixed validity window (no wall-clock read needed, and the user
    // trusts the fingerprint once): valid from 2024 through 2035.
    params.not_before = rcgen::date_time_ymd(2024, 1, 1);
    params.not_after = rcgen::date_time_ymd(2035, 1, 1);
    params.subject_alt_names = collect_sans(extra_sans);

    let key = KeyPair::generate().context("failed to generate a TLS key pair")?;
    let cert = params
        .self_signed(&key)
        .context("failed to self-sign the TLS certificate")?;
    Ok((cert.pem(), key.serialize_pem()))
}

// Always localhost + loopback, plus the machine hostname, its `.local` mDNS
// name, the primary LAN IP, and any admin extras (parsed as an IP when
// possible, else a DNS name). Deduplicated.
fn collect_sans(extra: &[String]) -> Vec<rcgen::SanType> {
    use rcgen::SanType;

    let mut dns: Vec<String> = vec!["localhost".to_string()];
    let mut ips: Vec<IpAddr> = vec![
        IpAddr::from([127, 0, 0, 1]),
        IpAddr::from([0, 0, 0, 0, 0, 0, 0, 1]),
    ];

    let host = hostname::get().unwrap_or_default();
    dns.extend(host_names(&host.to_string_lossy()));
    ips.extend(primary_lan_ip());

    for s in extra {
        match s.parse::<IpAddr>() {
            Ok(ip) => ips.push(ip),
            Err(_) => dns.push(s.clone()),
        }
    }

    dns.sort();
    dns.dedup();
    ips.sort();
    ips.dedup();

    let names = dns.into_iter().flat_map(|name| name.try_into());
    names
        .map(SanType::DnsName)
        .chain(ips.into_iter().map(SanType::IpAddress))
        .collect()
}

fn host_names(host: &str) -> Vec<String> {
    let host = host.trim();
    if host.is_empty() || host == "localhost" {
        return Vec::new();
    }
    let local = format!("{}.local", host.split('.').next().unwrap_or(host));
    vec![host.to_string(), local]
}

// A UDP connect sends no packet: the system picks the local address it would use. `None` with no
// default route.
fn primary_lan_ip() -> Option<IpAddr> {
    let sock = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
    let towards = [([192, 168, 255, 255], 9), ([8, 8, 8, 8], 53)].map(SocketAddr::from);
    sock.connect(&towards[..]).ok()?;
    sock.local_addr()
        .ok()
        .map(|a| a.ip())
        .filter(|ip| !ip.is_unspecified())
}

/// The HTTPS socket address to bind, from the config/host + resolved port.
pub fn https_addr(host: &str, port: u16) -> SocketAddr {
    let ip: IpAddr = host.parse().unwrap_or(IpAddr::from([0, 0, 0, 0]));
    SocketAddr::new(ip, port)
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use axum_server::tls_rustls::RustlsConfig;
    use rustls::crypto::aws_lc_rs::{self, kx_group};
    use rustls::crypto::{CryptoProvider, SupportedKxGroup};
    use rustls::pki_types::pem::PemObject;
    use rustls::pki_types::{CertificateDer, ServerName};
    use rustls::{
        ClientConfig, ClientConnection, Connection, NamedGroup, RootCertStore, ServerConfig,
        ServerConnection,
    };

    use super::*;
    use crate::install_crypto_provider;

    #[test]
    fn sans_always_include_localhost_and_loopback() {
        let sans = collect_sans(&[]);
        let has_localhost = sans
            .iter()
            .any(|s| matches!(s, rcgen::SanType::DnsName(n) if n.as_str() == "localhost"));
        assert!(has_localhost, "localhost DNS SAN missing");
        for loopback in ["127.0.0.1", "::1"] {
            let loopback = rcgen::SanType::IpAddress(loopback.parse().unwrap());
            assert!(sans.contains(&loopback), "{loopback:?} missing");
        }
    }

    #[test]
    fn extra_sans_split_ip_vs_dns() {
        let sans = collect_sans(&["10.1.2.3".to_string(), "nas.home".to_string()]);
        assert!(sans.iter().any(
            |s| matches!(s, rcgen::SanType::IpAddress(ip) if ip == &IpAddr::from([10, 1, 2, 3]))
        ));
        assert!(sans
            .iter()
            .any(|s| matches!(s, rcgen::SanType::DnsName(n) if n.as_str() == "nas.home")));
    }

    #[test]
    fn a_hostname_that_says_nothing_new_contributes_no_san() {
        assert!(host_names("").is_empty());
        assert!(host_names("   ").is_empty());
        assert!(host_names("localhost").is_empty());
        assert_eq!(host_names("nas.lan"), ["nas.lan", "nas.local"]);
        assert_eq!(host_names(" kroma "), ["kroma", "kroma.local"]);
    }

    #[test]
    fn generate_produces_pem_pair() {
        let (cert, key) = generate(&[]).expect("generate");
        assert!(cert.contains("BEGIN CERTIFICATE"));
        assert!(key.contains("PRIVATE KEY"));
    }

    #[test]
    fn a_hostname_that_is_not_an_ip_binds_every_interface() {
        assert_eq!(
            https_addr("127.0.0.1", 4443),
            SocketAddr::from(([127, 0, 0, 1], 4443))
        );
        assert_eq!(
            https_addr("kroma.local", 4443),
            SocketAddr::from(([0, 0, 0, 0], 4443))
        );
    }

    #[test]
    fn the_installed_provider_offers_the_hybrid_post_quantum_group_first() {
        install_crypto_provider();
        install_crypto_provider();

        let provider = CryptoProvider::get_default().expect("a provider is installed");

        assert_eq!(provider.kx_groups[0].name(), NamedGroup::X25519MLKEM768);
    }

    #[tokio::test]
    async fn a_client_that_prefers_the_hybrid_group_gets_a_post_quantum_key_exchange() {
        let scratch = kroma_testing::temp_dir("tls-pq");
        let (server, roots) = served(scratch.path()).await;

        let client = offering(&[kx_group::X25519MLKEM768, kx_group::X25519], roots);

        assert_eq!(handshake(server, client), NamedGroup::X25519MLKEM768);
    }

    #[tokio::test]
    async fn a_client_without_post_quantum_groups_still_connects() {
        let scratch = kroma_testing::temp_dir("tls-classical");
        let (server, roots) = served(scratch.path()).await;

        let client = offering(&[kx_group::X25519, kx_group::SECP256R1], roots);

        assert_eq!(handshake(server, client), NamedGroup::X25519);
    }

    async fn served(dir: &Path) -> (Arc<ServerConfig>, RootCertStore) {
        install_crypto_provider();
        let paths = ensure_self_signed(dir, &[]).expect("certificate");
        let config = RustlsConfig::from_pem_file(&paths.cert_pem, &paths.key_pem)
            .await
            .expect("server config");
        let pem = std::fs::read(&paths.cert_pem).expect("certificate pem");
        let mut roots = RootCertStore::empty();
        roots
            .add(CertificateDer::from_pem_slice(&pem).expect("certificate der"))
            .expect("trusted");
        (config.get_inner(), roots)
    }

    fn offering(groups: &[&'static dyn SupportedKxGroup], roots: RootCertStore) -> ClientConfig {
        let provider = CryptoProvider {
            kx_groups: groups.to_vec(),
            ..aws_lc_rs::default_provider()
        };
        ClientConfig::builder_with_provider(Arc::new(provider))
            .with_safe_default_protocol_versions()
            .expect("protocol versions")
            .with_root_certificates(roots)
            .with_no_client_auth()
    }

    fn handshake(server: Arc<ServerConfig>, client: ClientConfig) -> NamedGroup {
        let name = ServerName::try_from("localhost").expect("server name");
        let mut client =
            Connection::from(ClientConnection::new(Arc::new(client), name).expect("client"));
        let mut server = Connection::from(ServerConnection::new(server).expect("server"));
        for _ in 0..8 {
            relay(&mut client, &mut server);
            relay(&mut server, &mut client);
        }
        assert!(!client.is_handshaking() && !server.is_handshaking());
        client
            .negotiated_key_exchange_group()
            .expect("negotiated")
            .name()
    }

    fn relay(from: &mut Connection, to: &mut Connection) {
        let mut wire = Vec::new();
        while from.wants_write() {
            from.write_tls(&mut wire).expect("write");
        }
        let mut unread = wire.as_slice();
        while !unread.is_empty() {
            to.read_tls(&mut unread).expect("read");
            to.process_new_packets().expect("handshake");
        }
    }

    #[test]
    fn ensure_self_signed_persists_and_reuses() {
        let scratch = kroma_testing::temp_dir("tls-test");
        let dir = scratch.path();
        let a = ensure_self_signed(dir, &[]).expect("first");
        let cert1 = std::fs::read(&a.cert_pem).unwrap();
        let b = ensure_self_signed(dir, &[]).expect("second");
        let cert2 = std::fs::read(&b.cert_pem).unwrap();
        assert_eq!(cert1, cert2);

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(&b.key_pem)
                .expect("key metadata")
                .permissions()
                .mode();
            assert_eq!(mode & 0o777, 0o600);
        }
    }

    #[test]
    fn a_file_that_cannot_be_written_is_named() {
        for taken in ["cert.pem", "key.pem"] {
            let scratch = kroma_testing::temp_dir("tls-taken");
            std::fs::create_dir(scratch.path().join(taken)).unwrap();

            let failed = ensure_self_signed(scratch.path(), &[]).err().unwrap();

            assert!(failed.to_string().contains(taken), "{failed:#}");
        }
    }

    #[test]
    fn a_half_written_pair_is_regenerated_rather_than_served() {
        let scratch = kroma_testing::temp_dir("tls-heal");
        let dir = scratch.path();
        let first = ensure_self_signed(dir, &["nas.home".to_string()]).expect("first");
        let cert1 = std::fs::read(&first.cert_pem).unwrap();
        std::fs::remove_file(&first.key_pem).expect("lose the key");

        let healed = ensure_self_signed(dir, &[]).expect("healed");
        assert!(healed.key_pem.is_file());
        assert_ne!(std::fs::read(&healed.cert_pem).unwrap(), cert1);
    }
}
