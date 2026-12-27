//! Shared HTTP-handler helpers. The `spawn_blocking` DB combinators live on the
//! module host seam; the ones here carry the request's profiling scope to the
//! thread the work runs on.

use std::collections::HashSet;
use std::net::{IpAddr, SocketAddr};

use axum::http::{HeaderMap, StatusCode};
use axum::response::Response;
use serde::Deserialize;

use crate::api::error::json_error;
use crate::db;
use crate::model::{Audience, NotificationSpec};
use crate::services::notify;
use crate::services::pairing::Orphaned;
use crate::state::SharedState;

/// [`kroma_module_host::blocking`], with the work counted in this request.
pub(crate) async fn blocking<T, F>(f: F) -> Result<T, Response>
where
    F: FnOnce() -> anyhow::Result<T> + Send + 'static,
    T: Send + 'static,
{
    kroma_module_host::blocking(kroma_perf::carry(f)).await
}

/// The ids `p0`, `p1`, `p2`… that are not `taken`, the lowest first.
pub(crate) fn free_ids(taken: HashSet<String>) -> impl Iterator<Item = String> {
    (0u32..)
        .map(|n| format!("p{n}"))
        .filter(move |id| !taken.contains(id))
}

/// What a route answers, or the refusal it answers instead.
pub(crate) type Answer<T = Response> = Result<T, Response>;

/// [`kroma_module_host::query`], with the work counted in this request.
pub(crate) async fn query<T, F>(pool: &db::Pool, f: F) -> Result<T, Response>
where
    F: FnOnce(db::Pool) -> anyhow::Result<T> + Send + 'static,
    T: Send + 'static,
{
    let pool = pool.clone();
    blocking(move || f(pool)).await
}

/// Runs a service call off the async runtime. Its failures are usually the
/// caller's (an unknown TMDB id, a request that is gone), so an error answers
/// 400 with its message rather than a mute 500.
pub(crate) async fn service<T, F>(f: F) -> Result<T, Response>
where
    F: FnOnce() -> anyhow::Result<T> + Send + 'static,
    T: Send + 'static,
{
    match tokio::task::spawn_blocking(kroma_perf::carry(f)).await {
        Ok(Ok(v)) => Ok(v),
        Ok(Err(e)) => {
            // The top-level message is the caller's to act on; the chain below
            // it can name internal context (SQL, paths), so it goes to the log,
            // not the response body.
            tracing::debug!(error = %format!("{e:#}"), "service call failed");
            Err(json_error(StatusCode::BAD_REQUEST, &format!("{e}")))
        }
        Err(_) => Err(json_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal error",
        )),
    }
}

/// Sends `spec` to everyone `audience` names, off the async runtime: it writes a
/// row for each of them. No caller waits to hear that a notice went out.
pub(crate) async fn tell(state: &SharedState, audience: Audience, spec: NotificationSpec) {
    let state = state.clone();
    let _ = blocking(move || Ok(notify::emit(&state, &audience, &spec))).await;
}

/// `?secret=…`: how a device already in the world identifies its own pending
/// Quick Connect request. Newer callers send `X-Kroma-Pairing-Secret` instead,
/// and the handoff poll takes it in a POST body: a URL is logged everywhere.
///
/// Optional, because a caller that sends the header sends no query at all, and a
/// required field would reject it before the handler ever looked.
#[derive(Debug, Default, Deserialize)]
pub struct SecretQuery {
    pub secret: Option<String>,
}

/// Whether this address's word may be believed: loopback always (a proxy on the
/// same host), plus anything the operator named in `KROMA_TRUSTED_PROXIES`.
///
/// Trusting the wrong address is the whole danger, which is why the list is
/// empty by default and why it should never be widened to a range clients live
/// in: whoever matches it can claim to be anyone.
///
/// Canonical, because a dual-stack bind (`KROMA_HOST=::`) hands an IPv4 proxy
/// over as `::ffff:127.0.0.1`, which is neither loopback nor equal to
/// `127.0.0.1` nor inside any IPv4 CIDR until it is unmapped.
pub(crate) fn trusted(ip: IpAddr, list: &[String]) -> bool {
    let ip = ip.to_canonical();
    ip.is_loopback()
        || list.iter().any(|entry| {
            let entry = entry.trim();
            entry
                .parse::<IpAddr>()
                .is_ok_and(|named| named.to_canonical() == ip)
                || crate::services::playback::cidr_contains(entry, &ip)
        })
}

// The first entry from the right that no trusted proxy owns: each proxy appends the peer it saw,
// so the leftmost is the caller's to invent. With nothing but proxies, the leftmost.
fn forwarded_client<'a>(xff: &'a str, list: &[String]) -> Option<&'a str> {
    let hops: Vec<&str> = xff
        .split(',')
        .map(str::trim)
        .filter(|hop| !hop.is_empty())
        .collect();
    let leftmost = *hops.first()?;
    Some(
        hops.iter()
            .rev()
            .copied()
            .find(|hop| !hop.parse::<IpAddr>().is_ok_and(|ip| trusted(ip, list)))
            .unwrap_or(leftmost),
    )
}

fn forwarded_chain(headers: &HeaderMap) -> String {
    headers
        .get_all("x-forwarded-for")
        .iter()
        .filter_map(|line| line.to_str().ok())
        .collect::<Vec<_>>()
        .join(",")
}

/// Best client IP for playback accounting, the login brute-force guard, and the
/// network rule nearby pairing is built on.
///
/// `CF-Connecting-IP` / `X-Forwarded-For` are client-settable, so they are read
/// only from a peer worth believing (see [`trusted`]), and then only from the
/// part of the chain a trusted hop wrote (see [`forwarded_client`]). Taking the
/// leftmost entry outright would let anyone on the internet claim to be on your
/// subnet. `CF-Connecting-IP` is only a fallback for a chain-less request: nginx
/// and Caddy pass a caller's copy straight through, while Cloudflare's edge always
/// appends to `X-Forwarded-For` as well.
///
/// A proxy the server has NOT been told about is the other failure, and a quiet
/// one: its header is discarded, every request arrives wearing the proxy's own
/// address, and the server can no longer tell two clients apart at all.
pub(crate) fn client_ip(headers: &HeaderMap, addr: &SocketAddr, list: &[String]) -> String {
    if trusted(addr.ip(), list) {
        let chain = forwarded_chain(headers);
        if let Some(client) = forwarded_client(&chain, list) {
            return client.to_string();
        }
        if let Some(cf) = headers
            .get("cf-connecting-ip")
            .and_then(|v| v.to_str().ok())
        {
            let cf = cf.trim();
            if !cf.is_empty() {
                return cf.to_string();
            }
        }
    }
    addr.ip().to_string()
}

/// [`client_ip`] as one spelling per client: an IPv4 address that came in
/// mapped to IPv6 is written as IPv4.
pub(crate) fn client_address(headers: &HeaderMap, addr: &SocketAddr, list: &[String]) -> String {
    let seen = client_ip(headers, addr, list);
    seen.parse::<IpAddr>()
        .map_or(seen, |ip| ip.to_canonical().to_string())
}

const FORWARDING_HEADERS: &[&str] = &[
    "forwarded",
    "via",
    "x-forwarded-for",
    "x-forwarded-host",
    "x-real-ip",
    "cf-connecting-ip",
    "cf-ray",
];

/// Whether this request came through a proxy the server was not told to trust:
/// a peer nobody named that carries what a hop between a client and this
/// server writes. Such a request wears the proxy's address, not its sender's.
pub(crate) fn unseen_proxy(headers: &HeaderMap, addr: &SocketAddr, list: &[String]) -> bool {
    !trusted(addr.ip(), list)
        && FORWARDING_HEADERS
            .iter()
            .any(|name| headers.contains_key(*name))
}

/// Whether a Cloudflare tunnel carried this request: its edge stamps `CF-Ray`, and
/// only a peer worth believing can pass that along.
pub(crate) fn tunnelled(headers: &HeaderMap, addr: &SocketAddr, list: &[String]) -> bool {
    trusted(addr.ip(), list) && headers.contains_key("cf-ray")
}

/// Delete the tokens minted for a pairing request nobody will ever collect.
/// Best-effort cleanup: no caller waits on the outcome, and every store touched
/// by a handler hands its lapsed grants back this way.
pub(crate) async fn drop_orphans(state: &SharedState, orphans: impl IntoIterator<Item = Orphaned>) {
    for orphan in orphans {
        let token = orphan.token;
        let access = orphan.access_token;
        let _ = query(&state.db, move |pool| db::delete_session(&pool, &token)).await;
        let _ = query(&state.db, move |pool| {
            db::delete_access_token(&pool, &access)
        })
        .await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    fn ip_for(peer: [u8; 4], headers: &[(&str, &str)]) -> String {
        ip_for_trusting(peer, headers, &[])
    }

    fn ip_for_trusting(peer: [u8; 4], headers: &[(&str, &str)], trusted: &[String]) -> String {
        seen_from(IpAddr::from(peer), headers, trusted)
    }

    fn seen_from(peer: IpAddr, headers: &[(&str, &str)], trusted: &[String]) -> String {
        let mut map = HeaderMap::new();
        for (k, v) in headers {
            map.insert(
                axum::http::HeaderName::from_bytes(k.as_bytes()).unwrap(),
                HeaderValue::from_str(v).unwrap(),
            );
        }
        client_ip(&map, &SocketAddr::new(peer, 40000), trusted)
    }

    const LOOPBACK: [u8; 4] = [127, 0, 0, 1];
    const DIRECT: [u8; 4] = [192, 168, 1, 9];

    #[test]
    fn a_forwarded_header_is_read_only_from_a_loopback_peer() {
        assert_eq!(
            ip_for(DIRECT, &[("x-forwarded-for", "203.0.113.7")]),
            "192.168.1.9"
        );
        assert_eq!(
            ip_for(DIRECT, &[("cf-connecting-ip", "203.0.113.7")]),
            "192.168.1.9"
        );
    }

    #[test]
    fn the_forwarded_entry_taken_is_the_one_the_proxy_added() {
        assert_eq!(
            ip_for(
                LOOPBACK,
                &[("x-forwarded-for", "192.168.1.20, 203.0.113.7")]
            ),
            "203.0.113.7"
        );
        assert_eq!(
            ip_for(LOOPBACK, &[("x-forwarded-for", "203.0.113.7")]),
            "203.0.113.7"
        );
        assert_eq!(
            ip_for(
                LOOPBACK,
                &[("x-forwarded-for", "10.0.0.1, 172.16.0.1, 203.0.113.7")]
            ),
            "203.0.113.7"
        );
    }

    #[test]
    fn the_chain_a_proxy_appended_wins_over_a_cloudflare_header_it_passed_through() {
        assert_eq!(
            ip_for(
                LOOPBACK,
                &[
                    ("cf-connecting-ip", "192.168.1.20"),
                    ("x-forwarded-for", "203.0.113.7")
                ]
            ),
            "203.0.113.7"
        );
    }

    #[test]
    fn the_cloudflare_header_is_read_when_no_chain_came_with_it() {
        assert_eq!(
            ip_for(LOOPBACK, &[("cf-connecting-ip", "198.51.100.4")]),
            "198.51.100.4"
        );
    }

    #[test]
    fn a_proxy_that_is_not_on_loopback_is_believed_only_once_it_is_named() {
        // The proxy in another container: unnamed, every client arrives with its bridge address.
        const PROXY: [u8; 4] = [172, 18, 0, 2];
        let forwarded = [("x-forwarded-for", "192.168.1.20, 172.18.0.2")];

        assert_eq!(
            ip_for(PROXY, &forwarded),
            "172.18.0.2",
            "unnamed proxies are not believed"
        );
        assert_eq!(
            ip_for_trusting(PROXY, &forwarded, &["172.18.0.0/16".to_string()]),
            "192.168.1.20",
            "named, its header is what tells two clients apart"
        );
    }

    #[test]
    fn a_proxy_arriving_over_a_dual_stack_socket_is_the_same_proxy() {
        // `KROMA_HOST=::` takes IPv4 through the v6 socket, so the proxy shows up as
        // `::ffff:172.18.0.2`.
        let mapped: IpAddr = "::ffff:172.18.0.2".parse().unwrap();
        let forwarded = [("x-forwarded-for", "192.168.1.20, 172.18.0.2")];

        assert_eq!(
            seen_from(mapped, &forwarded, &["172.18.0.2".to_string()]),
            "192.168.1.20"
        );
        assert_eq!(
            seen_from(mapped, &forwarded, &["172.18.0.0/16".to_string()]),
            "192.168.1.20"
        );
        let mapped_loopback: IpAddr = "::ffff:127.0.0.1".parse().unwrap();
        assert_eq!(
            seen_from(mapped_loopback, &[("x-forwarded-for", "203.0.113.7")], &[]),
            "203.0.113.7"
        );
    }

    #[test]
    fn a_chain_of_named_proxies_is_walked_past_to_the_client() {
        const OUTER: [u8; 4] = [10, 8, 0, 4];
        let named = ["10.8.0.4".to_string(), "10.9.0.1/32".to_string()];

        assert_eq!(
            ip_for_trusting(
                OUTER,
                &[("x-forwarded-for", "203.0.113.7, 10.9.0.1, 10.8.0.4")],
                &named
            ),
            "203.0.113.7"
        );
        assert_eq!(
            ip_for_trusting(
                OUTER,
                &[("x-forwarded-for", "203.0.113.7, 198.51.100.9, 10.8.0.4")],
                &named
            ),
            "198.51.100.9"
        );
        assert_eq!(
            ip_for_trusting(OUTER, &[("x-forwarded-for", "10.9.0.1, 10.8.0.4")], &named),
            "10.9.0.1"
        );
    }

    #[test]
    fn a_named_proxy_is_believed_by_address_or_by_range() {
        const PROXY: [u8; 4] = [10, 8, 0, 4];
        let forwarded = [("x-forwarded-for", "203.0.113.7")];

        assert_eq!(
            ip_for_trusting(PROXY, &forwarded, &["10.8.0.4".to_string()]),
            "203.0.113.7"
        );
        assert_eq!(
            ip_for_trusting(PROXY, &forwarded, &["10.8.0.0/16".to_string()]),
            "203.0.113.7"
        );
        assert_eq!(
            ip_for_trusting(PROXY, &forwarded, &["10.8.".to_string()]),
            "203.0.113.7"
        );
        assert_eq!(
            ip_for_trusting(PROXY, &forwarded, &["10.9.0.4".to_string()]),
            "10.8.0.4"
        );
        assert_eq!(
            ip_for_trusting(PROXY, &forwarded, &["not-an-address".to_string()]),
            "10.8.0.4"
        );
    }

    #[test]
    fn a_proxy_named_by_an_ipv6_range_is_believed() {
        let proxy: IpAddr = "fd00:dead:beef::2".parse().unwrap();
        let forwarded = [("x-forwarded-for", "203.0.113.7")];

        assert_eq!(
            seen_from(proxy, &forwarded, &["fd00:dead:beef::/48".to_string()]),
            "203.0.113.7"
        );
        assert_eq!(
            seen_from(proxy, &forwarded, &["fd00:dead:beee::/48".to_string()]),
            "fd00:dead:beef::2"
        );
    }

    #[test]
    fn loopback_is_believed_without_being_named() {
        assert_eq!(
            ip_for(LOOPBACK, &[("x-forwarded-for", "203.0.113.7")]),
            "203.0.113.7"
        );
    }

    #[test]
    fn a_proxy_that_adds_its_own_header_line_is_the_one_believed() {
        let mut headers = HeaderMap::new();
        headers.append("x-forwarded-for", HeaderValue::from_static("192.168.1.50"));
        headers.append("x-forwarded-for", HeaderValue::from_static("203.0.113.7"));

        let seen = client_ip(
            &headers,
            &SocketAddr::new(IpAddr::from(LOOPBACK), 40000),
            &[],
        );

        assert_eq!(seen, "203.0.113.7");
    }

    #[test]
    fn a_forwarding_header_from_a_peer_nobody_named_is_an_unseen_proxy() {
        let bridge = SocketAddr::new(IpAddr::from([172, 18, 0, 2]), 40000);
        let mut headers = HeaderMap::new();
        headers.insert("via", HeaderValue::from_static("1.1 caddy"));

        assert!(unseen_proxy(&headers, &bridge, &[]));
        assert!(!unseen_proxy(
            &headers,
            &bridge,
            &["172.18.0.0/16".to_string()]
        ));
        assert!(!unseen_proxy(&HeaderMap::new(), &bridge, &[]));
    }

    #[test]
    fn a_loopback_peer_with_a_forwarding_header_is_a_proxy_already_believed() {
        let mut headers = HeaderMap::new();
        headers.insert("x-forwarded-for", HeaderValue::from_static("203.0.113.7"));

        let seen = unseen_proxy(
            &headers,
            &SocketAddr::new(IpAddr::from(LOOPBACK), 40000),
            &[],
        );

        assert!(!seen);
    }

    #[test]
    fn an_empty_or_absent_header_falls_back_to_the_peer() {
        assert_eq!(ip_for(LOOPBACK, &[]), "127.0.0.1");
        assert_eq!(ip_for(LOOPBACK, &[("x-forwarded-for", "  ")]), "127.0.0.1");
        assert_eq!(ip_for(LOOPBACK, &[("cf-connecting-ip", "")]), "127.0.0.1");
    }
}
