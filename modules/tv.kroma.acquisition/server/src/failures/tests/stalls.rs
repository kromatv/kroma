use std::sync::{Arc, Mutex};

use kroma::host::testing::StubHost;
use kroma::testing::Fake;

use super::super::*;
use super::{download, host};
use crate::points::torrents::db::{Point, method};

fn stalled_since_the_first_hour(host: StubHost) -> StubHost {
    let host = host.with_setting("acqStallHours", serde_json::json!(1));
    download(&host, "d1", "[1]", "downloading");
    progress::note(host.store(), "d1", 0.4, 1).unwrap();
    host
}

fn said() -> (Arc<Mutex<Vec<String>>>, impl Fn(String) + Send + 'static) {
    let said = Arc::new(Mutex::new(Vec::new()));
    let log = {
        let said = Arc::clone(&said);
        move |line: String| said.lock().unwrap().push(line)
    };
    (said, log)
}

#[test]
fn a_download_that_has_not_moved_for_the_limit_has_stalled() {
    let d = Download {
        id: "d".into(),
        kind: "movie".into(),
        tmdb_id: 1,
        season: None,
        episodes: None,
        release_title: "M".into(),
        info_hash: None,
        indexer_id: None,
        client_ref: String::new(),
        status: "downloading".into(),
        error: None,
        progress: 0.4,
        grabbed_at: 0,
    };

    assert!(stalled(&d, Some(0), 72 * HOUR_MS, 72));
    assert!(!stalled(&d, Some(0), 71 * HOUR_MS, 72));
    assert!(!stalled(&d, Some(0), 1000 * HOUR_MS, 0));
    assert!(!stalled(
        &Download {
            status: "completed".into(),
            ..d
        },
        Some(0),
        1000 * HOUR_MS,
        72
    ));
}

#[test]
fn a_download_still_moving_is_not_given_up_on_however_long_ago_it_was_grabbed() {
    let d = Download {
        id: "d".into(),
        kind: "movie".into(),
        tmdb_id: 1,
        season: None,
        episodes: None,
        release_title: "M".into(),
        info_hash: None,
        indexer_id: None,
        client_ref: String::new(),
        status: "downloading".into(),
        error: None,
        progress: 0.9,
        grabbed_at: 0,
    };

    assert!(!stalled(&d, Some(1000 * HOUR_MS), 1001 * HOUR_MS, 72));
}

#[test]
fn a_download_grabbed_long_ago_but_still_moving_survives_the_pass() {
    let host = host().with_setting("acqStallHours", serde_json::json!(72));
    download(&host, "d1", "[1]", "downloading");

    let summary = failure_pass(&host, &|_| {}).unwrap();

    assert_eq!(summary.stalled, 0);
}

#[test]
fn a_stalled_download_the_ledger_cannot_fail_is_left_for_the_next_pass() {
    let host = stalled_since_the_first_hour(host());
    let (said, log) = said();

    let summary = failure_pass(&host, &log).unwrap();

    assert_eq!(summary.stalled, 0);
    assert!(said.lock().unwrap()[0].starts_with("could not give up on"));
}

#[tokio::test]
async fn a_stalled_download_is_failed_in_the_ledger_and_its_release_blocked() {
    let ledger = Fake::<Point>::new()
        .answers::<method::SetStatus>(|change| Ok(change.error.as_deref() == Some("stalled")));
    let host = stalled_since_the_first_hour(ledger.serve(host()).await);
    let (said, log) = said();

    let summary = kroma::testing::blocking(move || failure_pass(&host, &log))
        .await
        .unwrap();

    assert_eq!((summary.stalled, summary.blocklisted), (1, 1));
    assert!(said.lock().unwrap()[0].contains("made no progress for 1 h"));
}
