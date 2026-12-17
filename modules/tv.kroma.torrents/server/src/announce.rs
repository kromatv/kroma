//! Tracker announce through the gateway, whose network resolves the names: the
//! engine's peer source besides peer exchange while its own trackers, DHT and LSD
//! are off. The gateway carries TCP only, so a UDP tracker is asked over HTTP on
//! its own host and port, which most open trackers serve as well.

use std::collections::HashSet;
use std::net::{Ipv4Addr, Ipv6Addr, SocketAddr, SocketAddrV4, SocketAddrV6};
use std::time::{Duration, Instant};

use crate::bencode::{self, Node};

const MAX_TRACKERS: usize = 8;
const CALL_SECS: u32 = 5;
const BUDGET: Duration = Duration::from_secs(12);
const ENOUGH_PEERS: usize = 50;

/// An announce through `proxy` under this session's peer id.
pub struct Announce<'a> {
    pub proxy: &'a str,
    pub peer_id: &'a [u8; 20],
    /// Which try this is for the same torrent. Each starts one tracker further
    /// down the list, so a tracker that never answers cannot spend every budget.
    pub turn: usize,
}

impl Announce<'_> {
    /// The peers the `.torrent`'s trackers return, IPv4 and IPv6, each once.
    pub fn of_torrent(&self, torrent_bytes: &[u8]) -> Vec<SocketAddr> {
        let Some(torrent) = bencode::parse(torrent_bytes) else {
            return Vec::new();
        };
        let Some(info) = torrent.get(b"info") else {
            return Vec::new();
        };
        let info_hash = crate::torrent_file::info_hash(info);
        self.to_trackers(&info_hash, announce_urls(&torrent))
    }

    /// The same for a magnet link, from its `xt` info hash and `tr` trackers.
    pub fn of_magnet(&self, magnet: &str) -> Vec<SocketAddr> {
        let Some(parsed) = crate::magnet::parse(magnet) else {
            return Vec::new();
        };
        let Some(info_hash) = parsed.info_hash else {
            return Vec::new();
        };
        self.to_trackers(&info_hash, parsed.trackers)
    }

    fn to_trackers(&self, info_hash: &[u8; 20], trackers: Vec<String>) -> Vec<SocketAddr> {
        let mut out = Vec::new();
        let mut seen = HashSet::new();
        let started = Instant::now();
        for url in self.in_turn(over_tcp(trackers)).iter().take(MAX_TRACKERS) {
            if started.elapsed() >= BUDGET || out.len() >= ENOUGH_PEERS {
                break;
            }
            let fresh = self
                .once(url, info_hash)
                .into_iter()
                .filter(|addr| seen.insert(*addr));
            out.extend(fresh);
        }
        out
    }

    fn in_turn(&self, mut trackers: Vec<String>) -> Vec<String> {
        let count = trackers.len();
        if count > 0 {
            trackers.rotate_left(self.turn % count);
        }
        trackers
    }

    fn once(&self, base: &str, info_hash: &[u8; 20]) -> Vec<SocketAddr> {
        let q = format!(
            "info_hash={}&peer_id={}&port=6881&uploaded=0&downloaded=0&left=1&numwant=200&compact=1&supportcrypto=1&event=started",
            urlencode(info_hash),
            urlencode(self.peer_id),
        );
        let sep = if base.contains('?') { '&' } else { '?' };
        let url = format!("{base}{sep}{q}");

        let fetch = kroma::http::Fetch::new()
            .purpose("peers-announce")
            .max_time(CALL_SECS)
            .socks5(self.proxy);
        match fetch.get(&url).and_then(|r| r.ensure_ok()) {
            Ok(resp) => parse_peers(&resp.body),
            Err(_) => Vec::new(),
        }
    }
}

/// Whether a magnet names a tracker an announce can ask, over HTTP or as the
/// HTTP twin of a UDP one. A link that is not a v1 magnet is not judged here.
pub fn names_a_tracker(magnet: &str) -> bool {
    crate::magnet::parse(magnet).is_none_or(|parsed| !over_tcp(parsed.trackers).is_empty())
}

fn over_tcp(trackers: Vec<String>) -> Vec<String> {
    let (http, other): (Vec<String>, Vec<String>) =
        trackers.into_iter().partition(|url| is_http(url));
    let twins = other.iter().filter_map(|url| http_twin(url));
    let mut seen = HashSet::new();
    http.into_iter()
        .chain(twins)
        .filter(|url| seen.insert(url.clone()))
        .collect()
}

fn is_http(url: &str) -> bool {
    url.starts_with("http://") || url.starts_with("https://")
}

fn http_twin(url: &str) -> Option<String> {
    let authority = url.strip_prefix("udp://")?.split(['/', '?', '#']).next()?;
    (!authority.is_empty()).then(|| format!("http://{authority}/announce"))
}

fn urlencode(bytes: &[u8]) -> String {
    let mut s = String::with_capacity(bytes.len() * 3);
    for &b in bytes {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            s.push(b as char);
        } else {
            s.push('%');
            s.push_str(&format!("{b:02X}"));
        }
    }
    s
}

fn parse_peers(body: &[u8]) -> Vec<SocketAddr> {
    let Some(answer) = bencode::parse(body) else {
        return Vec::new();
    };
    let v4 = answer
        .get(b"peers")
        .and_then(Node::bytes)
        .unwrap_or_default();
    let v6 = answer
        .get(b"peers6")
        .and_then(Node::bytes)
        .unwrap_or_default();
    let mut out: Vec<SocketAddr> = v4
        .as_chunks::<6>()
        .0
        .iter()
        .map(|c| {
            let ip = Ipv4Addr::new(c[0], c[1], c[2], c[3]);
            SocketAddr::V4(SocketAddrV4::new(ip, u16::from_be_bytes([c[4], c[5]])))
        })
        .collect();
    out.extend(v6.as_chunks::<18>().0.iter().map(|c| {
        let mut ip = [0u8; 16];
        ip.copy_from_slice(&c[..16]);
        let port = u16::from_be_bytes([c[16], c[17]]);
        SocketAddr::V6(SocketAddrV6::new(Ipv6Addr::from(ip), port, 0, 0))
    }));
    out
}

fn announce_urls(torrent: &Node<'_>) -> Vec<String> {
    let single = torrent.get(b"announce").into_iter();
    let tiers = torrent
        .get(b"announce-list")
        .and_then(Node::list)
        .unwrap_or_default()
        .iter()
        .flat_map(|tier| tier.list().unwrap_or_default());
    single
        .chain(tiers)
        .filter_map(Node::bytes)
        .map(|url| String::from_utf8_lossy(url).into_owned())
        .collect()
}

#[cfg(test)]
mod tests;
