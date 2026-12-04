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

/// Whether `ip` is routable on the public internet. An IPv6 address embedding an
/// IPv4 one (mapped, NAT64, 6to4) is judged by the IPv4 address it reaches.
pub fn is_public(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_public_v4(v4),
        IpAddr::V6(v6) => is_public_v6(v6),
    }
}

fn is_public_v4(ip: Ipv4Addr) -> bool {
    let [a, b, c, _] = ip.octets();
    let reserved = a == 0
        || a == 10
        || a == 127
        || (a == 100 && (64..128).contains(&b))
        || (a == 169 && b == 254)
        || (a == 172 && (16..32).contains(&b))
        || (a == 192 && b == 0 && c == 0)
        || (a == 192 && b == 0 && c == 2)
        || (a == 192 && b == 88 && c == 99)
        || (a == 192 && b == 168)
        || (a == 198 && (18..20).contains(&b))
        || (a == 198 && b == 51 && c == 100)
        || (a == 203 && b == 0 && c == 113)
        || a >= 224;
    !reserved
}

fn is_public_v6(ip: Ipv6Addr) -> bool {
    if let Some(v4) = embedded_v4(ip) {
        return is_public_v4(v4);
    }
    let s = ip.segments();
    let reserved = ip.is_unspecified()
        || ip.is_loopback()
        || s[0..6] == [0; 6]
        || (s[0] == 0x0100 && s[1..4] == [0; 3])
        || (s[0] == 0x2001 && s[1] == 0x0db8)
        || (s[0] & 0xfe00) == 0xfc00
        || (s[0] & 0xffc0) == 0xfe80
        || (s[0] & 0xffc0) == 0xfec0
        || (s[0] & 0xff00) == 0xff00;
    !reserved
}

fn embedded_v4(ip: Ipv6Addr) -> Option<Ipv4Addr> {
    let s = ip.segments();
    let tail = |hi: u16, lo: u16| Ipv4Addr::from((u32::from(hi) << 16) | u32::from(lo));
    if s[0..5] == [0; 5] && s[5] == 0xffff {
        return Some(tail(s[6], s[7]));
    }
    if s[0] == 0x0064 && s[1] == 0xff9b && s[2..6] == [0; 4] {
        return Some(tail(s[6], s[7]));
    }
    if s[0] == 0x2002 {
        return Some(tail(s[1], s[2]));
    }
    None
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
