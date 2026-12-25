use kroma::testing::{FakeUpstream, TempDir};

use super::site::{dune, session_over};
use crate::session::{Session, USER_AGENT};
use crate::IndexerConfig;

const API: &str = "
login:
  method: get
  path: api/me
  headers: {X-Step: [login]}
search:
  paths: [{path: api/search, response: {type: json}}]
  headers:
    Authorization: ['Bearer {{ .Config.apikey }}']
    user-agent: ['{{ .Config.useragent }}']
    Accept: application/json
  rows: {selector: data}
download:
  headers: {Referer: ['{{ .Config.sitelink }}list']}
  selectors: [{selector: a, attribute: href}]
";

const WITH_COOKIE: &str = "
login: {method: cookie, inputs: {cookie: 'sid=1'}}
search:
  headers: {cookie: [view=full]}
  rows: {selector: tr}
";

fn session_on(
    tracker: &FakeUpstream,
    definition: &str,
    settings: &[(&str, &str)],
) -> (Session, TempDir) {
    let names: String = settings
        .iter()
        .map(|(name, _)| format!("  - {{name: {name}, type: text}}\n"))
        .collect();
    let yaml = format!("id: demo\nname: Demo\ncaps: {{}}\nsettings:\n{names}{definition}");
    let cfg = IndexerConfig {
        base_url: format!("{}/", tracker.url()),
        settings: settings
            .iter()
            .map(|(name, value)| (name.to_string(), value.to_string()))
            .collect(),
    };
    session_over(&yaml, cfg, "idx-headers")
}

fn every_page() -> FakeUpstream {
    FakeUpstream::new().fallback(|_| "{}")
}

#[test]
fn every_request_to_the_site_carries_the_headers_the_definition_declares() {
    let tracker = every_page();
    let settings = [("apikey", "k3y\n"), ("useragent", "Mine/1.0")];
    let (session, _dir) = session_on(&tracker, API, &settings);

    session.search(&dune(), &[]);
    let _ = session.fetch_torrent(&format!("{}/dl/1.torrent", tracker.url()));

    let calls = tracker.requests();
    let paths: Vec<_> = calls.iter().map(|call| call.path()).collect();
    assert_eq!(paths, ["/api/me", "/api/search", "/dl/1.torrent"]);
    for call in &calls {
        assert_eq!(call.header("Authorization"), Some("Bearer k3y"));
        assert_eq!(call.header("Accept"), Some("application/json"));
        assert_eq!(call.header("X-Step"), Some("login"));
        assert_eq!(
            call.header("Referer"),
            Some(format!("{}/list", tracker.url()).as_str())
        );
    }
}

#[test]
fn a_declared_user_agent_replaces_the_usual_one_unless_it_is_left_empty() {
    let agents = |useragent: &str| {
        let tracker = every_page();
        let (session, _dir) = session_on(&tracker, API, &[("useragent", useragent)]);
        session.search(&dune(), &[]);
        let headers = tracker.requests().remove(0).headers;
        headers
            .into_iter()
            .filter(|(name, _)| name.eq_ignore_ascii_case("user-agent"))
            .map(|(_, value)| value)
            .collect::<Vec<_>>()
    };

    assert_eq!(agents("Mine/1.0"), ["Mine/1.0"]);
    assert_eq!(agents(""), [USER_AGENT]);
}

#[test]
fn a_declared_cookie_joins_the_session_it_does_not_replace() {
    let tracker = every_page();
    let (session, _dir) = session_on(&tracker, WITH_COOKIE, &[]);

    session.test().unwrap();
    let fetched = session.fetch_torrent(&format!("{}/dl", tracker.url()));

    assert!(fetched.is_ok());
    let sent = tracker.requests().remove(0);
    assert_eq!(sent.header("Cookie"), Some("sid=1; view=full"));
}

#[test]
fn a_download_on_another_site_is_told_nothing_the_definition_declares() {
    let tracker = every_page();
    let elsewhere = every_page();
    let (session, _dir) = session_on(&tracker, API, &[("apikey", "k3y")]);

    let fetched = session.fetch_torrent(&format!("{}/dl", elsewhere.url()));

    assert!(fetched.is_ok());
    let sent = elsewhere.requests().remove(0);
    assert_eq!(sent.header("Authorization"), None);
    assert_eq!(sent.header("Referer"), None);
    assert_eq!(sent.header("User-Agent"), Some(USER_AGENT));
}
