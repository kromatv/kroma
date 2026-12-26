use super::*;
use crate::segment::{Counters, Segment};
use crate::stats::{Repeat, Run};
use std::collections::HashMap;

fn looping_run() -> Run {
    Run {
        elapsed_ns: 14_800_000_000,
        status: Some(200),
        bytes: Some(2 * 1024 * 1024),
        segments: 651,
        kinds: BTreeMap::from([(
            "sql",
            Part {
                count: 651,
                total_ns: 900_000_000,
            },
        )]),
        worst_repeat: Repeat { key: 5, count: 217 },
        parts: HashMap::from([(
            5,
            Part {
                count: 217,
                total_ns: 300_000_000,
            },
        )]),
    }
}

fn row_of(stats: &ScopeStats) -> ScopeRow {
    let key = ScopeKey {
        kind: ScopeKind::Request,
        name: "GET /api/admin/pipeline/show/{id}".into(),
    };
    scope_row(&key, stats, &|k| Named {
        key: k.to_string(),
        ..Named::default()
    })
}

#[test]
fn a_route_running_one_query_per_episode_is_flagged() {
    let mut stats = ScopeStats::default();
    stats.record(&looping_run());

    let row = row_of(&stats);

    assert_eq!(row.worst_repeat.as_ref().map(|r| r.count), Some(217));
    assert!(row.flags.contains(&Flag::NPlusOne));
    assert!(row.flags.contains(&Flag::SlowP95));
    assert!(row.flags.contains(&Flag::LargeResponse));
    assert_eq!(row.parts[0].per_call, 217.0);
}

#[test]
fn a_statement_run_twice_is_counted_per_run() {
    let mut stats = SegmentStats::default();
    for rows in [3, 5] {
        let statement = Segment {
            kind: "sql",
            key: 1,
            elapsed_ns: 2_000_000,
            counters: Counters {
                rows,
                full_scan_steps: 400 * rows,
                ..Counters::default()
            },
            nested: false,
        };
        stats.record(&statement, "GET /api/people");
    }

    let row = segment_row(Named::default(), &stats);

    assert_eq!(
        (row.rows_per_call, row.full_scan_steps_per_call),
        (4.0, 1_600.0)
    );
    assert_eq!(row.flags, [Flag::FullScan]);
    assert_eq!(
        (row.callers[0].name.as_str(), row.callers[0].count),
        ("GET /api/people", 2)
    );
}

#[test]
fn a_route_called_once_has_every_percentile_at_its_one_time() {
    let mut timing = Timing::default();
    timing.record(1_290_000_000);

    let spread = spread_of(&timing);

    assert_eq!(spread.p50_ms, 1_290.0);
    assert_eq!(spread.p99_ms, spread.max_ms);
}

#[test]
fn a_route_called_twice_is_counted_per_call() {
    let mut stats = ScopeStats::default();
    let quick = Part {
        count: 1,
        total_ns: 100_000_000,
    };
    stats.record(&looping_run());
    stats.record(&Run {
        bytes: Some(0),
        segments: 1,
        kinds: BTreeMap::from([("sql", quick)]),
        parts: HashMap::from([(5, quick)]),
        ..Run::default()
    });

    let row = row_of(&stats);

    let sql = KindRow {
        per_call: 326.0,
        ms_per_call: 500.0,
    };
    assert_eq!(row.segments_per_call, 326.0);
    assert_eq!(row.kinds["sql"], sql);
    assert_eq!(row.parts[0].per_call, 109.0);
    assert_eq!(row.parts[0].ms_per_call, 200.0);
    assert_eq!(row.bytes_per_call, Some(1_048_576.0));
}

#[test]
fn a_repeat_is_named_from_the_second_time_on_and_a_size_once_one_is_known() {
    let mut stats = ScopeStats::default();
    let ran = |count| Run {
        worst_repeat: Repeat { key: 5, count },
        ..Run::default()
    };

    stats.record(&ran(1));
    let once = row_of(&stats);
    stats.record(&ran(2));
    let twice = row_of(&stats);

    assert_eq!((once.worst_repeat, once.bytes_per_call), (None, None));
    assert_eq!(twice.worst_repeat.map(|repeat| repeat.count), Some(2));
}
