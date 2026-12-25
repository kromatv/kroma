use kroma::http::Response;
use kroma::testing::{FakeUpstream, TempDir};

use super::site::session_over;
use crate::session::Session;
use crate::{IndexerConfig, Query};

const SEARCH: &str = r#"
id: demo
name: Demo
encoding: windows-1251
caps: {}
search:
  paths:
    - path: "found?story={{ .Keywords }}&full=1"
    - path: typed
    - {path: posted, method: post}
  inputs: {q: "{{ .Keywords }}"}
  rows: {selector: tr}
  fields:
    title: {selector: td}
    details: {selector: a, attribute: href}
    size: {selector: b}
"#;

fn page(details: &str) -> Vec<u8> {
    let before = b"<table><tr><td>\xc4\xfe\xed\xe0</td><td><a href=".as_slice();
    let after = b">x</a><b>1 GB</b></td></tr></table>";
    [before, details.as_bytes(), after].concat()
}

fn russian_tracker() -> FakeUpstream {
    FakeUpstream::new()
        .get("/found", |_| Response::new(200, page("/1")))
        .get("/typed", |_| Response::new(200, page("/2")))
        .post("/posted", |_| Response::new(200, page("/3")))
}

fn session_on(tracker: &FakeUpstream) -> (Session, TempDir) {
    let cfg = IndexerConfig {
        base_url: tracker.url(),
        settings: Default::default(),
    };
    session_over(SEARCH, cfg, "idx-encoding")
}

fn dune() -> Query {
    Query::Text {
        query: "Дюна 2".into(),
    }
}

#[test]
fn titles_are_read_in_the_encoding_the_definition_declares() {
    let tracker = russian_tracker();
    let (session, _dir) = session_on(&tracker);

    let found = session.search(&dune(), &[]);

    let titles: Vec<_> = found.releases.iter().map(|r| r.title.as_str()).collect();
    assert_eq!(titles, ["Дюна", "Дюна", "Дюна"], "{:?}", found.errors);
}

#[test]
fn a_search_is_sent_in_the_encoding_the_definition_declares() {
    let tracker = russian_tracker();
    let (session, _dir) = session_on(&tracker);

    session.search(&dune(), &[]);

    let query = "q=%C4%FE%ED%E0%202";
    let calls = tracker.requests();
    let asked: Vec<_> = calls
        .iter()
        .map(|call| call.url.trim_start_matches(&tracker.url()))
        .collect();
    assert_eq!(
        asked,
        [
            format!("/found?story=%C4%FE%ED%E0%202&full=1&{query}"),
            format!("/typed?{query}"),
            "/posted".to_string(),
        ]
    );
    assert_eq!(calls[2].body, query.as_bytes());
}
