use std::time::Duration;

use super::*;

const SALON: &str = "tv-salon-01";
const KEY: &str = "sha256//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
const SOON: Duration = Duration::from_millis(50);

fn of(account: &str, device: &str) -> Listener {
    Listener {
        device: device.to_string(),
        account: account.to_string(),
    }
}

fn salon() -> Listener {
    of("ana", SALON)
}

fn request(url: &str) -> PinnedRequest {
    PinnedRequest {
        url: url.to_string(),
        method: "PUT".to_string(),
        headers: BTreeMap::from([("hue-application-key".to_string(), "app-key-1".to_string())]),
        body: Some(r#"{"on":true}"#.to_string()),
        key: Some(KEY.to_string()),
    }
}

fn with_header(name: &str, value: &str) -> PinnedRequest {
    let mut request = bridge();
    request.headers.insert(name.to_string(), value.to_string());
    request
}

fn bridge() -> PinnedRequest {
    request("https://192.168.1.20/api/u/groups/1/action")
}

fn answer() -> PinnedAnswer {
    PinnedAnswer {
        status: 200,
        body: "[]".to_string(),
        key: KEY.to_string(),
    }
}

#[test]
fn a_listening_television_is_named_by_its_device_id() {
    let lan = LanRequests::default();

    assert!(lan.listen(1, salon()));

    assert_eq!(lan.televisions(), vec![SALON.to_string()]);
}

#[test]
fn a_full_list_takes_no_other_television() {
    let lan = LanRequests::default();
    for n in 0..MAX_TELEVISIONS {
        assert!(lan.listen(n as u64, of("ana", &format!("tv-number-{n:03}"))));
    }

    let another = lan.listen(1_000, salon());

    assert!(!another);
    assert_eq!(lan.televisions().len(), MAX_TELEVISIONS);
}

#[test]
fn each_account_finds_only_the_televisions_its_sessions_sign_in() {
    let lan = LanRequests::default();
    lan.listen(1, salon());
    lan.listen(2, of("ben", "tv-chambre-01"));

    let ana = lan.televisions_of("ana");
    let ben = lan.televisions_of("ben");
    let nobody = lan.televisions_of("cleo");

    assert_eq!(ana, vec![SALON.to_string()]);
    assert_eq!(ben, vec!["tv-chambre-01".to_string()]);
    assert!(nobody.is_empty());
    assert_eq!(lan.televisions().len(), 2);
}

#[test]
fn a_malformed_device_id_is_not_listed() {
    let lan = LanRequests::default();

    assert!(!lan.listen(1, of("ana", "tv")));

    assert!(lan.televisions().is_empty());
}

#[test]
fn a_new_socket_of_the_same_television_replaces_the_old_one() {
    let lan = LanRequests::default();
    lan.listen(1, salon());

    lan.listen(2, salon());
    let (connection, _asked) = lan.ask(SALON, &bridge()).unwrap();

    assert_eq!(connection, 2);
    assert_eq!(lan.televisions().len(), 1);
}

#[test]
fn a_television_nobody_listens_for_is_absent() {
    let lan = LanRequests::default();
    lan.listen(1, salon());
    lan.forget(1);

    let refused = lan.ask(SALON, &bridge()).err();

    assert_eq!(refused, Some(LanFailure::Absent));
}

#[test]
fn open_requests_are_bounded_per_television_and_closed_when_dropped() {
    let lan = LanRequests::default();
    lan.listen(1, salon());

    let first = lan.ask(SALON, &bridge()).unwrap();
    let _second = lan.ask(SALON, &bridge()).unwrap();
    let refused = lan.ask(SALON, &bridge()).err();
    drop(first);

    assert_eq!(refused, Some(LanFailure::Busy));
    assert!(lan.ask(SALON, &bridge()).is_ok());
}

#[tokio::test]
async fn the_socket_the_request_went_down_answers_and_no_other() {
    let lan = LanRequests::default();
    lan.listen(1, salon());
    lan.listen(2, of("ana", "tv-chambre-01"));
    let (_, mut asked) = lan.ask(SALON, &bridge()).unwrap();
    let id = asked.request_id().to_string();

    let impostor = lan.answer(2, &id, Ok(answer()));
    let own = lan.answer(1, &id, Ok(answer()));

    assert!(!impostor);
    assert!(own);
    assert_eq!(asked.answer(SOON).await, Some(Ok(answer())));
}

#[tokio::test]
async fn a_request_ends_when_its_television_goes_away() {
    let lan = LanRequests::default();
    lan.listen(1, salon());
    let (_, mut asked) = lan.ask(SALON, &bridge()).unwrap();

    lan.forget(1);

    assert_eq!(asked.answer(Duration::from_secs(60)).await, None);
}

#[test]
fn a_request_goes_to_a_private_address_over_https_only() {
    let refused = [
        "http://192.168.1.20/api",
        "https://8.8.8.8/api",
        "https://bridge.lan/api",
        "https://[fd00::1]/api",
        "https://user@192.168.1.20/api",
    ];

    for url in refused {
        assert!(!sendable(&request(url)), "{url}");
    }
    assert!(sendable(&request("https://10.0.0.2:8443/api")));
    assert!(sendable(&request("https://172.16.4.1/api")));
    assert!(sendable(&request("https://169.254.10.1/api")));
}

#[test]
fn a_request_with_another_method_a_long_body_or_a_bad_key_is_refused() {
    let patch = PinnedRequest {
        method: "PATCH".to_string(),
        ..bridge()
    };
    let long = PinnedRequest {
        body: Some("x".repeat(MAX_BODY + 1)),
        ..bridge()
    };
    let bad_key = PinnedRequest {
        key: Some("sha1//abc".to_string()),
        ..bridge()
    };
    let no_key = PinnedRequest {
        key: None,
        ..bridge()
    };

    assert!(!sendable(&patch));
    assert!(!sendable(&long));
    assert!(!sendable(&bad_key));
    assert!(sendable(&no_key));
    assert_eq!(
        LanRequests::default().ask(SALON, &patch).err(),
        Some(LanFailure::Refused)
    );
}

#[test]
fn a_request_with_a_header_that_belongs_to_the_connection_or_is_malformed_is_refused() {
    let refused = [
        with_header("Host", "192.168.1.30"),
        with_header("transfer-encoding", "chunked"),
        with_header("x key", "1"),
        with_header("", "1"),
        with_header(&"x".repeat(65), "1"),
        with_header("x-key", "a\r\nhost: elsewhere"),
        with_header("x-key", &"v".repeat(1025)),
    ];
    let many = PinnedRequest {
        headers: (0..17).map(|at| (format!("x-{at}"), "1".to_string())).collect(),
        ..bridge()
    };

    for request in &refused {
        assert!(!sendable(request), "{:?}", request.headers);
    }
    assert!(!sendable(&many));
    assert!(sendable(&with_header("Authorization", "Bearer a.b-c\td")));
    assert!(sendable(&PinnedRequest {
        headers: BTreeMap::new(),
        ..bridge()
    }));
}
