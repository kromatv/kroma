//! Which addresses belong to the public internet.

use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};

/// What a web URL points at, read without resolving anything.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WebTarget {
    pub https: bool,
    pub host: String,
    pub port: u16,
}

impl WebTarget {
    pub fn literal(&self) -> Option<IpAddr> {
        self.host.parse().ok()
    }

    /// Whether the host is a non-public address or a name no public resolver
    /// answers for (a single label, or a suffix reserved for local use): the
    /// traffic a VPN tunnel cannot reach.
    pub fn is_local(&self) -> bool {
        if let Some(ip) = self.literal() {
            return !is_public(ip);
        }
        let host = self.host.trim_end_matches('.').to_ascii_lowercase();
        !host.contains('.') || LOCAL_SUFFIXES.iter().any(|suffix| host.ends_with(suffix))
    }
}

const LOCAL_SUFFIXES: [&str; 7] = [
    ".local",
    ".lan",
    ".home",
    ".home.arpa",
    ".internal",
    ".localdomain",
    ".localhost",
];

/// The target of an absolute `http` or `https` URL. `None` for any other scheme,
/// no host, or credentials (`user@host`), which can disguise where a URL goes.
pub fn web_target(url: &str) -> Option<WebTarget> {
    let uri: http::Uri = url.parse().ok()?;
    let https = match uri.scheme_str()? {
        "https" => true,
        "http" => false,
        _ => return None,
    };
    let port = uri.port_u16().unwrap_or(if https { 443 } else { 80 });
    let host = host_of(&uri)?;
    Some(WebTarget { https, host, port })
}

/// The hosts a setting's value names as destinations: one URL of any scheme,
/// or a list of them. A broker's `mqtt://broker.lan:1883` names `broker.lan`;
/// a URL with credentials (`user@host`) names none.
pub fn named_hosts(value: &serde_json::Value) -> Vec<String> {
    match value {
        serde_json::Value::String(url) => named_host(url).into_iter().collect(),
        serde_json::Value::Array(urls) => urls.iter().flat_map(named_hosts).collect(),
        _ => Vec::new(),
    }
}

fn named_host(url: &str) -> Option<String> {
    let uri: http::Uri = url.parse().ok()?;
    uri.scheme_str()?;
    host_of(&uri)
}

fn host_of(uri: &http::Uri) -> Option<String> {
    let authority = uri.authority()?;
    if authority.as_str().contains('@') {
        return None;
    }
    let host = authority
        .host()
        .trim_start_matches('[')
        .trim_end_matches(']');
    (!host.is_empty()).then(|| host.to_string())
}

type Network = (Ipv6Addr, u32);

const fn v4([a, b, c]: [u8; 3], prefix: u32) -> Network {
    (Ipv4Addr::new(a, b, c, 0).to_ipv6_mapped(), 96 + prefix)
}

const fn v6([a, b]: [u16; 2], prefix: u32) -> Network {
    (Ipv6Addr::new(a, b, 0, 0, 0, 0, 0, 0), prefix)
}

const RESERVED: [Network; 21] = [
    v4([0, 0, 0], 8),
    v4([10, 0, 0], 8),
    v4([100, 64, 0], 10),
    v4([127, 0, 0], 8),
    v4([169, 254, 0], 16),
    v4([172, 16, 0], 12),
    v4([192, 0, 0], 24),
    v4([192, 0, 2], 24),
    v4([192, 88, 99], 24),
    v4([192, 168, 0], 16),
    v4([198, 18, 0], 15),
    v4([198, 51, 100], 24),
    v4([203, 0, 113], 24),
    v4([224, 0, 0], 3),
    v6([0, 0], 96),
    v6([0x0100, 0], 64),
    v6([0x2001, 0x0db8], 32),
    v6([0xfc00, 0], 7),
    v6([0xfe80, 0], 10),
    v6([0xfec0, 0], 10),
    v6([0xff00, 0], 8),
];

const NAT64: Network = v6([0x0064, 0xff9b], 96);
const SIX_TO_FOUR: Network = v6([0x2002, 0], 16);

/// Whether `ip` is routable on the public internet. An IPv6 address embedding an
/// IPv4 one (mapped, NAT64, 6to4) is judged by the IPv4 address it reaches.
pub fn is_public(ip: IpAddr) -> bool {
    let reached = match ip {
        IpAddr::V4(v4) => v4.to_ipv6_mapped(),
        IpAddr::V6(v6) => through_v4(v6).unwrap_or(v6),
    };
    !RESERVED.iter().any(|network| within(reached, *network))
}

fn within(ip: Ipv6Addr, (network, prefix): Network) -> bool {
    let host_bits = 128 - prefix;
    u128::from(ip) >> host_bits == u128::from(network) >> host_bits
}

fn through_v4(ip: Ipv6Addr) -> Option<Ipv6Addr> {
    let [_, a, b, .., c, d] = ip.segments();
    let (high, low) = if within(ip, NAT64) {
        (c, d)
    } else if within(ip, SIX_TO_FOUR) {
        (a, b)
    } else {
        return None;
    };
    Some(Ipv6Addr::new(0, 0, 0, 0, 0, 0xffff, high, low))
}

/// The address this machine reaches the internet from, read off the routing
/// table. `None` on a machine with no route out, which would otherwise report
/// loopback or the wildcard.
#[cfg(not(target_family = "wasm"))]
pub fn primary_address() -> Option<IpAddr> {
    // Connecting a UDP socket sends no packets; it only consults the routing table.
    let socket = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("8.8.8.8:80").ok()?;
    let ip = socket.local_addr().ok()?.ip();
    (!ip.is_loopback() && !ip.is_unspecified()).then_some(ip)
}

#[cfg(test)]
mod tests;
