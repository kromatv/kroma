use super::*;

const PAGE: &str = "https://example.org/film";

fn asking() -> FetchRequest {
    FetchRequest {
        purpose: "page".to_string(),
        method: "GET".to_string(),
        url: PAGE.to_string(),
        headers: Vec::new(),
        body: Vec::new(),
        max_time_secs: 1,
        max_bytes: None,
        max_redirects: None,
        follow_redirects: false,
        public_only: false,
        https_only: false,
        sealed: false,
        http2: false,
        digest: None,
    }
}

#[test]
fn a_test_that_asks_for_the_network_is_told_what_it_asked_for() {
    let answers = [
        Offline.fetch(&asking()),
        Offline.download(&asking(), "/data/film"),
    ];

    let refusal = format!("a test component reaches no network: GET {PAGE}");
    assert_eq!(answers.map(Result::unwrap_err), [refusal.clone(), refusal]);
}

#[test]
fn a_test_that_asks_the_core_is_told_there_is_none() {
    let request = Request {
        method: "GET".to_string(),
        path: "/api/_host/settings".to_string(),
        headers: Vec::new(),
        body: Vec::new(),
    };

    assert_eq!(
        Offline.host_api(&request).unwrap_err(),
        "a test component has no core to call: GET /api/_host/settings"
    );
}
