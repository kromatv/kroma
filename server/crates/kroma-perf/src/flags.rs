use serde::Serialize;

use crate::report::{RepeatRow, ScopeRow, SegmentRow, Spread};
use crate::slow::REPEATS_FLAGGED;

const LARGE_RESPONSE_BYTES: f64 = 1024.0 * 1024.0;
const FULL_SCAN_STEPS: f64 = 1_000.0;

/// A problem a row shows by its numbers alone, named the same in the page and
/// in the export so a reader can filter on it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Flag {
    NPlusOne,
    SlowP95,
    ColdOutlier,
    LargeResponse,
    ServerErrors,
    FullScan,
    AutoIndex,
    TempSort,
}

pub(crate) fn scope_flags(row: &ScopeRow) -> Vec<Flag> {
    let looped = |worst: &RepeatRow| worst.count >= REPEATS_FLAGGED;
    let large = |bytes: f64| bytes >= LARGE_RESPONSE_BYTES;
    raised([
        (row.worst_repeat.iter().any(looped), Flag::NPlusOne),
        (row.spread.p95_ms >= 500.0, Flag::SlowP95),
        (is_cold_outlier(&row.spread), Flag::ColdOutlier),
        (row.bytes_per_call.is_some_and(large), Flag::LargeResponse),
        (row.server_errors > 0, Flag::ServerErrors),
    ])
}

pub(crate) fn segment_flags(row: &SegmentRow) -> Vec<Flag> {
    let is_sql = row.segment.kind == "sql";
    let slow_ms = if is_sql { 100.0 } else { 250.0 };
    let steps = row.full_scan_steps_per_call;
    raised([
        (row.spread.p95_ms >= slow_ms, Flag::SlowP95),
        (is_cold_outlier(&row.spread), Flag::ColdOutlier),
        (steps >= FULL_SCAN_STEPS, Flag::FullScan),
        (row.auto_indexes > 0, Flag::AutoIndex),
        (row.sorts > 0 && row.spread.mean_ms >= 1.0, Flag::TempSort),
    ])
}

fn is_cold_outlier(spread: &Spread) -> bool {
    spread.max_ms >= 1_000.0 && spread.max_ms >= 10.0 * spread.p50_ms
}

fn raised(signs: [(bool, Flag); 5]) -> Vec<Flag> {
    let shown = signs.into_iter().filter(|(shows, _)| *shows);
    shown.map(|(_, flag)| flag).collect()
}

#[cfg(test)]
mod tests;
