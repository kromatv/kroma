use std::collections::BTreeMap;

use super::*;
use crate::report::Named;
use crate::scope::ScopeKind;

fn route(spread: Spread) -> ScopeRow {
    ScopeRow {
        kind: ScopeKind::Request,
        name: "GET /api/home".into(),
        spread,
        server_errors: 0,
        client_errors: 0,
        segments_per_call: 0.0,
        kinds: BTreeMap::new(),
        max_segments: 0,
        worst_repeat: None,
        bytes_per_call: None,
        parts: Vec::new(),
        flags: Vec::new(),
    }
}

fn repeated(count: u32) -> Option<RepeatRow> {
    Some(RepeatRow {
        segment: Named::default(),
        count,
    })
}

fn spread(p95_ms: f64, mean_ms: f64) -> Spread {
    Spread {
        p95_ms,
        mean_ms,
        ..Spread::default()
    }
}

fn segment(kind: &str, spread: Spread) -> SegmentRow {
    SegmentRow {
        segment: Named {
            kind: kind.into(),
            ..Named::default()
        },
        spread,
        ..SegmentRow::default()
    }
}

#[test]
fn a_route_at_every_limit_shows_every_flag() {
    let row = ScopeRow {
        worst_repeat: repeated(20),
        bytes_per_call: Some(1_048_576.0),
        server_errors: 1,
        ..route(spread(500.0, 0.0))
    };

    assert_eq!(
        scope_flags(&row),
        [
            Flag::NPlusOne,
            Flag::SlowP95,
            Flag::LargeResponse,
            Flag::ServerErrors
        ]
    );
}

#[test]
fn a_route_just_under_every_limit_shows_none() {
    let row = ScopeRow {
        worst_repeat: repeated(19),
        bytes_per_call: Some(1_048_575.0),
        ..route(spread(499.9, 0.0))
    };

    assert_eq!(scope_flags(&row), []);
}

#[test]
fn a_statement_at_every_limit_shows_every_flag() {
    let row = SegmentRow {
        full_scan_steps_per_call: 1_000.0,
        auto_indexes: 1,
        sorts: 1,
        ..segment("sql", spread(100.0, 1.0))
    };

    assert_eq!(
        segment_flags(&row),
        [
            Flag::SlowP95,
            Flag::FullScan,
            Flag::AutoIndex,
            Flag::TempSort
        ]
    );
}

#[test]
fn a_statement_just_under_every_limit_shows_none() {
    let row = SegmentRow {
        full_scan_steps_per_call: 999.0,
        sorts: 1,
        ..segment("sql", spread(99.9, 0.9))
    };

    assert_eq!(segment_flags(&row), []);
}

#[test]
fn a_long_statement_that_sorts_nothing_is_no_sort() {
    let row = segment("sql", spread(0.0, 40.0));

    assert_eq!(segment_flags(&row), []);
}

#[test]
fn anything_but_a_statement_may_take_a_quarter_second() {
    let flags = |p95_ms| segment_flags(&segment("fs", spread(p95_ms, 0.0)));

    assert_eq!(flags(249.9), []);
    assert_eq!(flags(250.0), [Flag::SlowP95]);
}

#[test]
fn a_call_over_a_second_and_ten_times_the_median_is_a_cold_one() {
    let cold = |p50_ms, max_ms| {
        is_cold_outlier(&Spread {
            p50_ms,
            max_ms,
            ..Spread::default()
        })
    };

    assert!(cold(100.0, 1_000.0));
    assert!(!cold(100.1, 1_000.0));
    assert!(!cold(1.0, 999.9));
}
