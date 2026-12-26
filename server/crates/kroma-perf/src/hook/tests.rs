use super::*;
use crate::profiler::Window;
use crate::stats::SegmentStats;

fn traced_connection() -> rusqlite::Connection {
    install();
    let connection = rusqlite::Connection::open_in_memory().unwrap();
    connection.execute_batch("CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO t (name) VALUES ('a'), ('b'), ('c');").unwrap();
    connection
}

fn sql_key(label: &str) -> u64 {
    profiler().catalog.key_for("sql", label, Some("memory"))
}

#[test]
fn a_statement_run_in_a_scope_is_counted_with_its_rows() {
    let connection = traced_connection();
    let scope = profiler().request("GET", "/test/hook-rows").unwrap();
    let _entered = scope.enter();

    let names: Vec<String> = connection
        .prepare("SELECT name FROM t WHERE id > ?1 ORDER BY name")
        .unwrap()
        .query_map([0], |row| row.get(0))
        .unwrap()
        .collect::<Result<_, _>>()
        .unwrap();

    assert_eq!(names.len(), 3);
    let stats = &profiler().window(Window::Hour).segments
        [&sql_key("SELECT name FROM t WHERE id > ?1 ORDER BY name")];
    assert_eq!(stats.counters.rows, 3);
    assert_eq!(stats.callers["GET /test/hook-rows"], 1);
}

#[test]
fn a_scan_without_an_index_is_counted_as_one() {
    let connection = traced_connection();

    connection
        .query_row(
            "SELECT count(*) AS scanned FROM t WHERE name = 'b'",
            [],
            |r| r.get::<_, i64>(0),
        )
        .unwrap();

    let stats = &profiler().window(Window::Hour).segments
        [&sql_key("SELECT count(*) AS scanned FROM t WHERE name = 'b'")];
    assert!(stats.counters.full_scan_steps > 0, "{stats:?}");
}

#[test]
fn the_same_query_for_different_list_lengths_is_one_entry() {
    let connection = traced_connection();

    connection
        .query_row(
            "SELECT count(*) FROM t WHERE id IN (?1, ?2) AND 1 = 1",
            [1, 2],
            |r| r.get::<_, i64>(0),
        )
        .unwrap();
    connection
        .query_row(
            "SELECT count(*) FROM t WHERE id IN (?1, ?2, ?3) AND 1 = 1",
            [1, 2, 3],
            |r| r.get::<_, i64>(0),
        )
        .unwrap();

    let stats = &profiler().window(Window::Hour).segments
        [&sql_key("SELECT count(*) FROM t WHERE id IN (?…) AND 1 = 1")];
    assert_eq!(stats.timing.count, 2);
}

#[test]
fn a_database_is_reported_under_the_name_the_process_gives_it() {
    name_databases(|path| Some(default_name(path).replace("perf-named", "the library")));

    let origins =
        ["/data/perf-named.db", "/data/kroma.db", ""].map(|path| origin_of(Path::new(path)));

    assert_eq!(
        origins,
        ["the library", "kroma", "memory"].map(|name| Some(name.to_string()))
    );
}

#[test]
fn a_text_sqlite_does_not_have_reads_as_none() {
    // SAFETY: null stands for no text.
    let text = unsafe { text_at(std::ptr::null()) };

    assert!(text.is_empty());
}

#[test]
fn an_ignored_database_is_never_traced() {
    install();
    let dir = kroma_testing::temp_dir("perf-hook-ignored");
    let path = dir.path().join("quiet.db");
    ignore_database(&path);
    let connection = rusqlite::Connection::open(&path).unwrap();

    connection
        .execute_batch("CREATE TABLE quiet_marker (x)")
        .unwrap();

    let key = profiler()
        .catalog
        .key_for("sql", "CREATE TABLE quiet_marker (x)", Some("quiet"));
    assert!(!profiler().window(Window::Hour).segments.contains_key(&key));
}

fn stats_of(label: &str) -> SegmentStats {
    profiler().window(Window::Hour).segments[&sql_key(label)].clone()
}

#[test]
fn a_statement_run_again_counts_only_its_own_steps() {
    let connection = traced_connection();
    let label = "SELECT count(*) AS again FROM t WHERE name = 'b'";
    let mut statement = connection.prepare(label).unwrap();
    let mut steps = || {
        statement.query_row([], |row| row.get::<_, i64>(0)).unwrap();
        stats_of(label).counters.full_scan_steps
    };

    let first = steps();

    assert_eq!(steps(), 2 * first);
}

#[test]
fn a_lookup_by_its_key_scans_and_sorts_nothing() {
    let connection = traced_connection();
    let label = "SELECT name AS looked_up FROM t WHERE id = 2";
    let scope = profiler().request("GET", "/test/lookup").unwrap();

    let entered = scope.enter();
    let name: String = connection.query_row(label, [], |row| row.get(0)).unwrap();
    drop(entered);

    let one_row = Counters {
        rows: 1,
        ..Counters::default()
    };
    assert_eq!(name, "b");
    assert_eq!(stats_of(label).counters, one_row);
    assert_eq!(profiler().finish(&scope, None, None).kinds["sql"].count, 1);
}

#[test]
fn a_statement_that_fires_a_trigger_is_timed_as_one() {
    let connection = traced_connection();
    connection
        .execute_batch("CREATE TRIGGER copied AFTER INSERT ON t WHEN new.name = 'd' BEGIN INSERT INTO t (name) VALUES ('e'); END;")
        .unwrap();

    connection
        .execute("INSERT INTO t (name) VALUES ('d')", [])
        .unwrap();

    assert_eq!(OPEN.with(|open| open.borrow().len()), 0);
}

#[test]
fn a_statement_already_running_is_timed_by_sqlite_alone() {
    let connection = traced_connection();
    let label = "SELECT name AS already_running FROM t";
    let mut statement = connection.prepare(label).unwrap();
    let mut rows = statement.query([]).unwrap();
    rows.next().unwrap();

    OPEN.with(|open| open.borrow_mut().clear());
    while rows.next().unwrap().is_some() {}

    let stats = stats_of(label);
    assert_eq!(stats.counters.rows, 0);
    assert_eq!(stats.timing.total_ns % 1_000_000, 0);
}

#[test]
fn the_oldest_of_too_many_open_statements_is_forgotten() {
    (0..=OPEN_STATEMENTS_KEPT).for_each(started);

    assert!(take(0).is_none());
    assert!(take(1).is_some());
}
