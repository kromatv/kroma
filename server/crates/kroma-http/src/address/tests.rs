use super::*;

fn public(ip: &str) -> bool {
    is_public(ip.parse().unwrap())
}

#[test]
fn a_row_of_the_table_is_the_network_it_names() {
    let network = |ip: &str, prefix: u32| (ip.parse::<Ipv6Addr>().unwrap(), prefix);

    assert_eq!(v4([100, 64, 0], 10), network("::ffff:100.64.0.0", 106));
    assert_eq!(v6([0x2001, 0x0db8], 32), network("2001:db8::", 32));
}

#[test]
fn internet_addresses_are_public() {
    for ip in [
        "1.1.1.1",
        "104.20.23.154",
        "172.32.0.1",
        "100.128.0.1",
        "2606:4700::1111",
    ] {
        assert!(public(ip), "{ip}");
    }
}

#[test]
fn every_non_internet_ipv4_range_is_refused() {
    for ip in [
        "0.0.0.0",
        "10.1.2.3",
        "100.64.0.1",
        "127.0.0.1",
        "169.254.169.254",
        "172.16.0.1",
        "172.31.255.255",
        "192.0.0.8",
        "192.0.2.1",
        "192.88.99.1",
        "192.168.1.1",
        "198.18.0.1",
        "198.51.100.1",
        "203.0.113.1",
        "224.0.0.251",
        "239.255.255.250",
        "240.0.0.1",
        "255.255.255.255",
    ] {
        assert!(!public(ip), "{ip}");
    }
}

#[test]
fn the_addresses_beside_a_refused_ipv4_range_are_public() {
    for ip in [
        "1.0.0.0",
        "9.255.255.255",
        "11.0.0.0",
        "100.63.255.255",
        "100.128.0.0",
        "126.255.255.255",
        "128.0.0.0",
        "169.253.255.255",
        "169.255.0.0",
        "172.15.255.255",
        "172.32.0.0",
        "191.255.255.255",
        "192.0.1.0",
        "192.0.3.0",
        "192.88.98.255",
        "192.88.100.0",
        "192.167.255.255",
        "192.169.0.0",
        "198.17.255.255",
        "198.20.0.0",
        "198.51.99.255",
        "198.51.101.0",
        "203.0.112.255",
        "203.0.114.0",
        "223.255.255.255",
    ] {
        assert!(public(ip), "{ip}");
    }
}

#[test]
fn the_addresses_beside_a_refused_ipv6_range_are_public() {
    for ip in [
        "::1:0:0",
        "100:0:0:1::",
        "2001:db7:ffff::",
        "2001:db9::",
        "fbff:ffff::",
        "fe00::",
        "fe7f:ffff::",
    ] {
        assert!(public(ip), "{ip}");
    }
}

#[test]
fn every_non_internet_ipv6_range_is_refused() {
    for ip in [
        "::",
        "::1",
        "::10.0.0.1",
        "100::1",
        "2001:db8::1",
        "fc00::1",
        "fd12:3456::1",
        "fe80::1",
        "fec0::1",
        "ff02::fb",
    ] {
        assert!(!public(ip), "{ip}");
    }
}

#[test]
fn a_web_target_takes_its_port_from_the_scheme_when_none_is_written() {
    let target = |https, port| {
        let host = "push.example".into();
        Some(WebTarget { https, host, port })
    };

    assert_eq!(web_target("https://push.example/v2"), target(true, 443));
    assert_eq!(web_target("http://push.example/v2"), target(false, 80));
    assert_eq!(web_target("http://push.example:8080/"), target(false, 8080));
}

#[test]
fn a_bracketed_ipv6_host_is_a_literal_address() {
    let target = web_target("https://[2001:db8::1]/").unwrap();

    assert_eq!(target.literal(), Some("2001:db8::1".parse().unwrap()));
}

#[test]
fn a_host_the_internet_cannot_answer_for_is_local() {
    for url in [
        "http://192.168.1.20:9117/api",
        "http://jackett:9117/",
        "http://localhost:8191/v1",
        "http://nas.local/",
        "http://flaresolverr.home.arpa:8191/",
        "http://box.lan./",
        "http://[fd00::1]/",
    ] {
        assert!(web_target(url).unwrap().is_local(), "{url}");
    }
    for url in [
        "https://tracker.example.org/announce",
        "https://1.1.1.1/",
        "https://jackett.example.com/",
    ] {
        assert!(!web_target(url).unwrap().is_local(), "{url}");
    }
}

#[test]
fn a_url_that_is_not_plainly_a_web_address_has_no_target() {
    for url in [
        "ftp://push.example/",
        "file:///etc/passwd",
        "https://user:pass@push.example/",
        "https://push.example@127.0.0.1/",
        "/relative/path",
        "not a url",
    ] {
        assert_eq!(web_target(url), None, "{url}");
    }
}

#[test]
fn an_ipv6_address_is_judged_by_the_ipv4_address_it_embeds() {
    assert!(!public("::ffff:127.0.0.1"));
    assert!(!public("::ffff:192.168.1.1"));
    assert!(!public("64:ff9b::10.0.0.1"));
    assert!(!public("2002:c0a8:0101::1"));
    assert!(!public("2002:0a00:0001:ffff::"));
    assert!(public("::ffff:1.1.1.1"));
    assert!(public("64:ff9b::1.1.1.1"));
    assert!(public("2002:0101:0101::10.0.0.1"));
}

#[test]
fn a_setting_names_the_host_of_a_url_whatever_its_scheme() {
    assert_eq!(
        named_host("mqtt://broker.lan:1883").as_deref(),
        Some("broker.lan")
    );
    assert_eq!(
        named_host("mqtts://[fd00::5]:8883").as_deref(),
        Some("fd00::5")
    );
    assert_eq!(
        named_host("https://ha.example.com/api/webhook/kroma").as_deref(),
        Some("ha.example.com")
    );
}

#[test]
fn a_url_with_credentials_or_no_scheme_names_no_host() {
    for url in [
        "mqtt://user:pass@broker.lan:1883",
        "broker.lan:1883",
        "/relative/path",
        "not a url",
    ] {
        assert_eq!(named_host(url), None, "{url}");
    }
}
