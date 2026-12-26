use super::*;

#[test]
fn a_switched_off_profiler_opens_no_scope() {
    let profiler = Profiler::new();
    profiler.set_enabled(false);

    let scope = profiler.request("GET", "/api/home");

    assert!(scope.is_none());
}

#[test]
fn a_segment_recorded_inside_a_request_counts_in_both() {
    let profiler = Profiler::new();
    let scope = profiler.request("GET", "/api/shows/{id}").unwrap();
    let _entered = scope.enter();

    profiler.record(Measured {
        kind: "fs",
        label: "stat",
        origin: Some("/volume1"),
        elapsed: Duration::from_millis(40),
    });
    let finished = profiler.finish(&scope, Some(200), Some(10));

    assert_eq!(finished.kinds["fs"].count, 1);
    assert_eq!(finished.kinds["fs"].total_ns, 40_000_000);
    let hour = profiler.window(Window::Hour);
    let key = profiler.catalog.key_for("fs", "stat", Some("/volume1"));
    assert_eq!(hour.segments[&key].callers["GET /api/shows/{id}"], 1);
}

#[test]
fn a_request_looping_over_one_query_keeps_its_waterfall() {
    let profiler = Profiler::new();
    let scope = profiler
        .request("GET", "/api/admin/pipeline/show/{id}")
        .unwrap();
    let _entered = scope.enter();
    for _ in 0..crate::slow::REPEATS_FLAGGED {
        profiler.record(Measured {
            kind: "sql",
            label: "SELECT id FROM files WHERE item_id = ?1",
            origin: Some("core"),
            elapsed: Duration::from_micros(80),
        });
    }

    profiler.finish(&scope, Some(200), None);

    let kept = profiler.slow_request(scope.id()).unwrap();
    assert_eq!(kept.name, "GET /api/admin/pipeline/show/{id}");
    assert_eq!(kept.events.len(), crate::slow::REPEATS_FLAGGED as usize);
    assert_eq!(kept.repeats[0].count, crate::slow::REPEATS_FLAGGED);
}

#[test]
fn the_memory_timeline_outlives_a_restart_and_names_each_minute_once() {
    let dir = kroma_testing::temp_dir("perf-memory");
    let path = dir.path().join("perf.db");
    let before = Profiler::new();
    before.attach(Store::open(&path, "1").unwrap());
    before.note_memory(&Counted::default(), vec![("sqlite".into(), 1)]);
    before.tick();
    assert_eq!(before.memory_since(0).len(), 1);

    let after = Profiler::new();
    after.attach(Store::open(&path, "1").unwrap());
    std::thread::sleep(Duration::from_millis(2));
    after.note_memory(&Counted::default(), vec![("sqlite".into(), 2)]);

    let held: Vec<u64> = after
        .memory_since(0)
        .iter()
        .map(|r| r.held["sqlite"])
        .collect();
    assert_eq!(held, vec![1, 2]);
}

#[test]
fn a_store_attached_after_a_restart_knows_the_names_saved_before() {
    let dir = kroma_testing::temp_dir("perf-attach");
    let path = dir.path().join("perf.db");
    let before = Profiler::new();
    before.attach(Store::open(&path, "1").unwrap());
    let key = before.catalog.key_for("sql", "SELECT 1", Some("core"));
    before.tick();

    let after = Profiler::new();
    after.attach(Store::open(&path, "1").unwrap());

    assert_eq!(
        after.describe(key).map(|name| name.label),
        Some("SELECT 1".into())
    );
}

fn with_a_request_over_an_hour_ago() -> Profiler {
    let profiler = Profiler::new();
    *profiler.recent.lock().unwrap() = Recent::new(now_ms() - 2 * HOUR_MS);
    one_request(&profiler);
    profiler
}

fn one_request(profiler: &Profiler) {
    let scope = profiler.request("GET", "/api/home").unwrap();
    let _entered = scope.enter();
    profiler.record(Measured {
        kind: "fs",
        label: "stat",
        origin: None,
        elapsed: Duration::from_millis(1),
    });
    profiler.finish(&scope, Some(200), None);
}

fn requests_over(profiler: &Profiler, window: Window) -> u64 {
    let scopes = profiler.window(window).scopes;
    scopes.values().map(|stats| stats.timing.count).sum()
}

#[test]
fn a_day_without_a_store_is_what_the_process_remembers() {
    let profiler = with_a_request_over_an_hour_ago();
    profiler.tick();
    one_request(&profiler);

    assert_eq!(requests_over(&profiler, Window::Day), 2);
    assert_eq!(requests_over(&profiler, Window::Hour), 1);
}

#[test]
fn a_day_with_a_store_counts_the_hour_it_took_once() {
    let dir = kroma_testing::temp_dir("perf-day");
    let profiler = with_a_request_over_an_hour_ago();
    profiler.attach(Store::open(&dir.path().join("perf.db"), "1").unwrap());
    profiler.tick();
    one_request(&profiler);

    assert_eq!(requests_over(&profiler, Window::Day), 2);
    let segments = profiler.window(Window::Day).segments;
    let calls: u64 = segments.values().map(|s| s.callers["GET /api/home"]).sum();
    assert_eq!(calls, 2);
}

#[test]
fn a_store_that_lost_its_tables_leaves_what_the_process_remembers() {
    let dir = kroma_testing::temp_dir("perf-broken");
    let path = dir.path().join("perf.db");
    let store = Store::open(&path, "1").unwrap();
    rusqlite::Connection::open(&path)
        .unwrap()
        .execute_batch("DROP TABLE history; DROP TABLE catalog;")
        .unwrap();
    let profiler = with_a_request_over_an_hour_ago();

    profiler.attach(store);
    profiler.tick();
    one_request(&profiler);

    assert_eq!(requests_over(&profiler, Window::Day), 1);
}

#[test]
fn a_window_is_as_long_as_its_name_says() {
    let hours = [Window::Hour, Window::Day, Window::Week, Window::Month]
        .map(|window| window.millis() / 3_600_000);

    assert_eq!(hours, [1, 24, 168, 720]);
}

#[test]
fn a_finished_run_says_where_its_time_went() {
    let finished = Finished {
        name: r#"GET /api/"odd\route""#.into(),
        total: Duration::from_micros(12_340),
        kinds: [(
            "sql",
            Part {
                count: 3,
                total_ns: 4_500_000,
            },
        )]
        .into(),
    };

    assert_eq!(
        finished.server_timing(),
        r#"total;dur=12.3, scope;desc="GET /api/oddroute", sql;dur=4.5;desc="3 sql""#
    );
}
