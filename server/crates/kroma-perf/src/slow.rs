use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::ring::Ring;
use crate::scope::{Event, Scope};
use crate::stats::{repeats, Part, Repeat, Run};

pub(crate) const SLOW_MS: u64 = 250;
pub(crate) const REPEATS_FLAGGED: u32 = 20;
const REPEATS_LISTED: usize = 5;

/// One request worth looking at after the fact: slower than the threshold, or
/// running one segment over and over. Carries its whole waterfall.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct SlowRequest {
    pub id: u64,
    pub at_ms: i64,
    pub name: String,
    pub status: Option<u16>,
    pub total_us: u64,
    pub kinds: BTreeMap<String, Part>,
    pub segments: u32,
    pub bytes: Option<u64>,
    pub repeats: Vec<Repeat>,
    pub events: Vec<Event>,
    pub dropped_events: u32,
}

impl SlowRequest {
    pub(crate) fn worth_keeping(run: &Run) -> bool {
        run.elapsed_ns >= SLOW_MS * 1_000_000 || run.worst_repeat.count >= REPEATS_FLAGGED
    }

    pub(crate) fn of(scope: &Scope, run: &Run) -> SlowRequest {
        let trace = scope.0.trace.lock().unwrap();
        let mut repeats: Vec<Repeat> = repeats(&trace.parts).collect();
        repeats.sort_by_key(|r| std::cmp::Reverse(r.count));
        repeats.truncate(REPEATS_LISTED);
        SlowRequest {
            id: scope.id(),
            at_ms: scope.0.started_ms,
            name: scope.name().to_string(),
            status: run.status,
            total_us: run.elapsed_ns / 1_000,
            kinds: run
                .kinds
                .iter()
                .map(|(kind, part)| ((*kind).to_string(), *part))
                .collect(),
            segments: run.segments,
            bytes: run.bytes,
            repeats,
            events: trace.events.clone(),
            dropped_events: trace.dropped_events,
        }
    }
}

pub(crate) type SlowRing = Ring<SlowRequest, 300>;

#[cfg(test)]
mod tests {
    use super::*;

    fn run(ms: u64, repeat: u32) -> Run {
        Run {
            elapsed_ns: ms * 1_000_000,
            worst_repeat: Repeat {
                key: 1,
                count: repeat,
            },
            ..Run::default()
        }
    }

    #[test]
    fn a_fast_request_with_a_loop_of_queries_is_kept() {
        assert!(SlowRequest::worth_keeping(&run(5, REPEATS_FLAGGED)));
        assert!(SlowRequest::worth_keeping(&run(SLOW_MS, 1)));
        assert!(!SlowRequest::worth_keeping(&run(
            SLOW_MS - 1,
            REPEATS_FLAGGED - 1
        )));
    }

    #[test]
    fn a_slow_request_is_told_in_microseconds() {
        let scope = Scope::new(crate::scope::ScopeKind::Request, "GET /api/x".into());

        let slow = SlowRequest::of(&scope, &run(300, 1));

        assert_eq!((slow.id, slow.total_us), (scope.id(), 300_000));
    }
}
