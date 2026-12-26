use std::time::Duration;

use super::*;
use crate::segment::Measured;
use crate::slow::REPEATS_FLAGGED;
use crate::store::{Store, Unsaved};

const MINUTE_MS: i64 = 60_000;

fn looping_request(profiler: &Profiler) -> u64 {
    let scope = profiler.request("GET", "/api/home").unwrap();
    let _entered = scope.enter();
    for _ in 0..REPEATS_FLAGGED {
        profiler.record(Measured {
            kind: "sql",
            label: "SELECT 1",
            origin: Some("core"),
            elapsed: Duration::from_micros(1_500),
        });
    }
    profiler.finish(&scope, Some(200), None);
    scope.id()
}

fn stored(id: u64, at_ms: i64) -> SlowRequest {
    SlowRequest {
        id,
        at_ms,
        ..SlowRequest::default()
    }
}

#[test]
fn a_slow_request_is_told_in_milliseconds_with_its_waterfall() {
    let profiler = Profiler::new_for_tests();
    let event = Event {
        key: 9,
        offset_us: 2_500,
        duration_us: 1_250,
        rows: 4,
    };
    let sql = Part {
        count: 20,
        total_ns: 30_000_000,
    };

    let report = profiler.slow_report_of(&SlowRequest {
        total_us: 251_500,
        kinds: [("sql".to_string(), sql)].into(),
        events: vec![event],
        ..stored(7, 1)
    });

    let step = &report.waterfall[0];
    assert_eq!(report.total_ms, 251.5);
    assert_eq!(
        report.kinds["sql"],
        KindTotal {
            count: 20,
            ms: 30.0
        }
    );
    assert_eq!(
        (step.offset_ms, step.duration_ms, step.rows),
        (2.5, 1.25, 4)
    );
    assert_eq!(step.segment.label, "#9");
}

#[test]
fn the_slow_requests_of_an_hour_are_listed_newest_first_and_once() {
    let dir = kroma_testing::temp_dir("perf-slow-list");
    let store = Store::open(&dir.path().join("perf.db"), "1").unwrap();
    let ago = |minutes| now_ms() - minutes * MINUTE_MS;
    let slow = vec![stored(1, ago(90)), stored(2, ago(30))];
    let unsaved = Unsaved {
        slow,
        ..Unsaved::default()
    };
    store.save(&unsaved).unwrap();
    let profiler = Profiler::new_for_tests();
    profiler.attach(store);
    let latest = looping_request(&profiler);
    profiler.tick();

    let listed = profiler.slow_list(Window::Hour);

    let ids: Vec<&str> = listed.iter().map(|request| request.id.as_str()).collect();
    assert_eq!(ids, [latest.to_string().as_str(), "2"]);
    assert!(listed.iter().all(|request| request.waterfall.is_empty()));
    let whole = profiler.slow_report(latest).unwrap();
    assert_eq!(whole.waterfall.len(), REPEATS_FLAGGED as usize);
}

#[test]
fn a_slow_request_counts_from_the_moment_it_started() {
    let profiler = Profiler::new_for_tests();
    let id = looping_request(&profiler);
    let started_ms = profiler.slow_request(id).unwrap().at_ms;

    assert_eq!(profiler.slow_from(started_ms).len(), 1);
    assert_eq!(profiler.slow_from(started_ms + 1), []);
}
