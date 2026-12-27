//! Resolving a request's host once, refusing anything off the public internet,
//! and pinning curl to the address that was checked.

use std::net::{IpAddr, SocketAddr, ToSocketAddrs};

use anyhow::{bail, Context, Result};

use crate::address::{is_public, web_target};
use crate::config::option_line;

// Curl is handed the vetted address and never asks the resolver again, so DNS
// rebinding cannot swap in a private one between the check and the connect.
pub(crate) fn public_resolve_line(url: &str) -> Result<String> {
    let target =
        web_target(url).with_context(|| format!("{url} is not a plain http or https URL"))?;
    let (host, port) = (target.host.as_str(), target.port);
    if let Some(literal) = target.literal() {
        ensure_public(host, literal)?;
        return Ok(String::new());
    }
    let resolved = (host, port).to_socket_addrs();
    let addrs: Vec<SocketAddr> = resolved
        .with_context(|| format!("resolve {host}"))?
        .collect();
    pinned(host, &addrs)
}

fn pinned(host: &str, addrs: &[SocketAddr]) -> Result<String> {
    let Some(first) = addrs.first() else {
        bail!("{host} resolved to no address");
    };
    for addr in addrs {
        ensure_public(host, addr.ip())?;
    }
    let ip = match first.ip() {
        IpAddr::V4(v4) => v4.to_string(),
        IpAddr::V6(v6) => format!("[{v6}]"),
    };
    Ok(option_line(
        "resolve",
        &format!("{host}:{}:{ip}", first.port()),
    ))
}

fn ensure_public(host: &str, ip: IpAddr) -> Result<()> {
    if !is_public(ip) {
        bail!("{host} resolves to {ip}, which is not a public internet address");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_public_literal_needs_no_pin() {
        assert_eq!(public_resolve_line("https://1.1.1.1/x").unwrap(), "");
    }

    #[test]
    fn a_private_or_loopback_literal_is_refused() {
        for url in [
            "http://127.0.0.1:4040/api/_host/settings",
            "https://192.168.1.1/",
            "https://[::1]/",
            "https://[fe80::1]:8443/",
            "http://169.254.169.254/latest/meta-data",
        ] {
            let err = public_resolve_line(url).unwrap_err().to_string();
            assert!(
                err.contains("not a public internet address"),
                "{url}: {err}"
            );
        }
    }

    #[test]
    fn a_name_that_resolves_to_loopback_is_refused() {
        let err = public_resolve_line("https://localhost:9/")
            .unwrap_err()
            .to_string();

        assert!(err.contains("not a public internet address"), "{err}");
    }

    #[test]
    fn a_name_is_pinned_to_the_first_of_its_addresses_when_all_are_public() {
        let pin = |addrs: &[&str]| {
            let addrs: Vec<SocketAddr> = addrs.iter().map(|at| at.parse().unwrap()).collect();
            pinned("kroma.tv", &addrs)
        };

        let v4 = pin(&["1.1.1.1:443", "[2606:4700::1]:443"]).unwrap();
        let v6 = pin(&["[2606:4700::1]:443"]).unwrap();

        assert_eq!(v4, option_line("resolve", "kroma.tv:443:1.1.1.1"));
        assert_eq!(v6, option_line("resolve", "kroma.tv:443:[2606:4700::1]"));
        assert!(pin(&["1.1.1.1:443", "10.0.0.1:443"]).is_err());
        assert!(pin(&[]).is_err());
    }

    #[test]
    fn a_url_without_a_web_scheme_is_refused() {
        assert!(public_resolve_line("ftp://example.com/x").is_err());
        assert!(public_resolve_line("not a url").is_err());
    }
}
