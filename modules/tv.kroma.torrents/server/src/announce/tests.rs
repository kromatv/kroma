use super::*;
use crate::test_support::{Asked, socks5_serving};

const PEER_ID: &[u8; 20] = b"-KR0001-abcdefghijkl";
const HASH: &str = "0123456789abcdef0123456789abcdef01234567";
const HASH_ENCODED: &str = "%01%23Eg%89%AB%CD%EF%01%23Eg%89%AB%CD%EF%01%23Eg";

fn two_peers() -> Vec<u8> {
    let mut v = b"d8:intervali1800e5:peers12:".to_vec();
    v.extend_from_slice(&[198, 51, 100, 1, 0x1a, 0xe1, 198, 51, 100, 2, 0x1a, 0xe2]);
    v.push(b'e');
    v
}

fn through(proxy: &str) -> Announce<'_> {
    Announce {
        proxy,
        peer_id: PEER_ID,
        turn: 0,
    }
}

fn magnet(trackers: &[&str]) -> String {
    let mut m = format!("magnet:?xt=urn:btih:{HASH}");
    for tr in trackers {
        m.push_str("&tr=");
        m.push_str(tr);
    }
    m
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn a_magnet_is_announced_through_the_proxy_which_resolves_the_tracker_name() {
    let (proxy, asked) = socks5_serving(two_peers());

    let peers =
        through(&proxy).of_magnet(&magnet(&["http%3A%2F%2Ftracker.invalid%3A6969%2Fannounce"]));

    let seen = asked.try_recv().unwrap();
    assert_eq!(
        peers,
        vec![
            "198.51.100.1:6881".parse::<SocketAddr>().unwrap(),
            "198.51.100.2:6882".parse().unwrap(),
        ]
    );
    assert_eq!(seen.target, "tracker.invalid:6969");
    assert!(seen.request.starts_with(&format!(
        "GET /announce?info_hash={HASH_ENCODED}&peer_id=-KR0001-abcdefghijkl&"
    )));
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn a_udp_tracker_is_asked_over_http_on_its_own_host_and_port_after_the_http_ones() {
    let (proxy, asked) = socks5_serving(b"d5:peers0:e".to_vec());
    let trackers = [
        "udp%3A%2F%2Fopen.invalid%3A1337%2Fannounce",
        "http://t1.invalid/announce",
        "udp://bare.invalid:6969",
    ];

    through(&proxy).of_magnet(&magnet(&trackers));

    let asked: Vec<Asked> = asked.try_iter().collect();
    let targets: Vec<&str> = asked.iter().map(|a| a.target.as_str()).collect();
    assert_eq!(
        targets,
        ["t1.invalid:80", "open.invalid:1337", "bare.invalid:6969"]
    );
    assert!(asked[2].request.starts_with("GET /announce?info_hash="));
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn a_tracker_listed_both_ways_is_asked_once() {
    let (proxy, asked) = socks5_serving(b"d5:peers0:e".to_vec());
    let trackers = [
        "http://same.invalid:6969/announce",
        "udp://same.invalid:6969/announce",
    ];

    through(&proxy).of_magnet(&magnet(&trackers));

    assert_eq!(asked.try_iter().count(), 1);
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn at_most_eight_trackers_are_asked_in_one_turn() {
    let (proxy, asked) = socks5_serving(b"d5:peers0:e".to_vec());
    let trackers: Vec<String> = (1..=10)
        .map(|n| format!("http://t{n}.invalid/announce"))
        .collect();
    let trackers: Vec<&str> = trackers.iter().map(String::as_str).collect();

    through(&proxy).of_magnet(&magnet(&trackers));

    assert_eq!(asked.try_iter().count(), 8);
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn each_turn_starts_one_tracker_further_down_the_list() {
    let (proxy, asked) = socks5_serving(b"d5:peers0:e".to_vec());
    let announce = Announce {
        turn: 4,
        ..through(&proxy)
    };

    announce.of_magnet(&magnet(&[
        "http://t1.invalid/a",
        "http://t2.invalid/a",
        "udp://t3.invalid:1/a",
    ]));

    let targets: Vec<String> = asked.try_iter().map(|a| a.target).collect();
    assert_eq!(targets, ["t2.invalid:80", "t3.invalid:1", "t1.invalid:80"]);
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn once_a_tracker_returns_enough_peers_no_other_is_asked() {
    let mut answer = format!("d5:peers{}:", 6 * 60).into_bytes();
    for n in 0..60_u8 {
        answer.extend_from_slice(&[198, 51, 100, n, 0x1a, 0xe1]);
    }
    answer.push(b'e');
    let (proxy, asked) = socks5_serving(answer);

    let peers = through(&proxy).of_magnet(&magnet(&["http://t1.invalid/a", "http://t2.invalid/a"]));

    assert_eq!(peers.len(), 60);
    assert_eq!(asked.try_iter().count(), 1);
}

#[test]
fn only_a_magnet_with_an_http_or_udp_tracker_names_one() {
    assert!(names_a_tracker(&magnet(&[
        "udp://open.invalid:1337/announce"
    ])));
    assert!(names_a_tracker(&magnet(&["https://t1.invalid/announce"])));
    assert!(!names_a_tracker(&magnet(&["wss://t1.invalid"])));
    assert!(!names_a_tracker(&magnet(&[])));
    assert!(names_a_tracker("not a magnet"));
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn a_peer_two_trackers_return_is_handed_over_once() {
    let (proxy, _asked) = socks5_serving(two_peers());

    let peers = through(&proxy).of_magnet(&magnet(&[
        "http://t1.invalid/announce",
        "http://t2.invalid/announce",
    ]));

    assert_eq!(peers.len(), 2);
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn a_torrent_file_is_announced_under_the_hash_of_its_info_dict_keeping_the_tracker_query() {
    let (proxy, asked) = socks5_serving(two_peers());
    let torrent = b"d8:announce45:http://tracker.invalid/announce?passkey=abc124:infod3:foo3:baree";

    let peers = through(&proxy).of_torrent(torrent);

    let seen = asked.try_recv().unwrap();
    assert_eq!(peers.len(), 2);
    assert!(seen.request.starts_with(
        "GET /announce?passkey=abc12&info_hash=m%22b%12o%EBn%C7%BD4d%93P%25%C8%C6%09%C0%11%9D&"
    ));
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn nothing_is_asked_without_a_v1_info_hash() {
    let (proxy, asked) = socks5_serving(two_peers());
    let v2_only = format!(
        "magnet:?xt=urn:btmh:1220{}&tr=http://t1.invalid/announce",
        "ab".repeat(32)
    );

    let from_v2 = through(&proxy).of_magnet(&v2_only);
    let from_garbage = through(&proxy).of_magnet("not a magnet");
    let from_no_info = through(&proxy).of_torrent(b"d8:announce26:http://t1.invalid/announcee");

    assert!(from_v2.is_empty() && from_garbage.is_empty() && from_no_info.is_empty());
    assert!(asked.try_recv().is_err());
}

#[test]
fn a_tracker_behind_a_dead_proxy_yields_no_peers() {
    let peers = through("127.0.0.1:1").of_magnet(&magnet(&["http://t1.invalid/announce"]));

    assert!(peers.is_empty());
}

#[test]
fn every_tier_of_an_announce_list_is_read() {
    let t = b"d8:announce3:url13:announce-listll4:url1el4:url24:url3ee4:infod3:foo3:baree";

    assert_eq!(
        announce_urls(&bencode::parse(t).unwrap()),
        ["url", "url1", "url2", "url3"]
    );
}

#[test]
fn parses_v4_and_v6_peers() {
    let mut v = Vec::new();
    v.extend_from_slice(b"d8:completei5e");
    v.extend_from_slice(b"5:peers6:");
    v.extend_from_slice(&[1, 2, 3, 4, 0x1a, 0xe1]);
    v.extend_from_slice(b"6:peers618:");
    let mut ip6 = [0u8; 16];
    ip6[15] = 1;
    v.extend_from_slice(&ip6);
    v.extend_from_slice(&[0x1a, 0xe2]);
    v.push(b'e');
    let peers = parse_peers(&v);
    assert_eq!(peers.len(), 2);
    assert!(peers.iter().any(|p| p.is_ipv4() && p.port() == 6881));
    assert!(peers.iter().any(|p| p.is_ipv6() && p.port() == 6882));
}

#[test]
fn a_single_announce_is_the_one_tracker() {
    let t = bencode::parse(b"d8:announce3:url4:infod3:foo3:baree").unwrap();

    assert_eq!(announce_urls(&t), vec!["url".to_string()]);
}
