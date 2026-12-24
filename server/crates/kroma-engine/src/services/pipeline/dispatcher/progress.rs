use std::time::{Duration, Instant};

use crate::db;
use crate::db::pipeline::TaskResult;
use crate::infra::events::ServerEvent;
use crate::services::jobs::{now_ms, JobContext};

use super::super::stage::Stage;

// How often the drain logs a progress line (with elapsed + ETA) during a long
// run, so a multi-minute stage isn't silent between "in scope" and "finished".
const LOG_EVERY_MS: i64 = 10_000;

// Human-readable elapsed time (`820 ms` · `4.3 s` · `2 min 05 s` · `1 h 07 min`).
pub(super) fn fmt_dur(d: Duration) -> String {
    let ms = d.as_millis();
    if ms < 1000 {
        return format!("{ms} ms");
    }
    let secs = d.as_secs();
    if secs < 60 {
        return format!("{:.1} s", d.as_secs_f64());
    }
    let (m, s) = (secs / 60, secs % 60);
    if m < 60 {
        format!("{m} min {s:02} s")
    } else {
        format!("{} h {:02} min", m / 60, m % 60)
    }
}

const STATS_EVERY_MS: i64 = 1000;

/// How far one drain has come: what it processed out of the tasks it started
/// with, and when it last said so.
pub(super) struct Progress<'a> {
    stage: &'a Stage,
    ctx: &'a JobContext,
    total: usize,
    processed: usize,
    failed: usize,
    started: Instant,
    stats_sent_at: i64,
    logged_at: i64,
}

impl<'a> Progress<'a> {
    pub(super) fn of(stage: &'a Stage, ctx: &'a JobContext, total: usize) -> Self {
        Self {
            stage,
            ctx,
            total,
            processed: 0,
            failed: 0,
            started: Instant::now(),
            stats_sent_at: 0,
            logged_at: now_ms(),
        }
    }

    pub(super) fn record(&mut self, results: &[TaskResult]) {
        self.processed += results.len();
        self.failed += results.iter().filter(|r| r.error.is_some()).count();
        self.ctx
            .progress(self.processed.min(self.total), self.total);
        self.send_stats_at(now_ms());
        self.log_at(now_ms());
    }

    pub(super) fn log_cancelled(&self) {
        self.ctx.info(format!(
            "{}: cancelled after {}/{} in {}",
            self.stage.short,
            self.processed,
            self.total,
            fmt_dur(self.started.elapsed()),
        ));
    }

    // At most once a second: the event is cheap but the count query is a
    // round-trip.
    fn send_stats_at(&mut self, now: i64) {
        if now - self.stats_sent_at >= STATS_EVERY_MS {
            self.stats_sent_at = now;
            emit_stats(self.stage, self.ctx);
        }
    }

    // `storyboard: 605/4146, 0 failed · 3 min 12 s elapsed · ~18 min 40 s left`
    fn log_at(&mut self, now: i64) {
        if now - self.logged_at < LOG_EVERY_MS {
            return;
        }
        self.logged_at = now;
        self.ctx.info(format!(
            "{}: {}/{}, {} failed · {} elapsed · ~{} left",
            self.stage.short,
            self.processed,
            self.total,
            self.failed,
            fmt_dur(self.started.elapsed()),
            self.time_left(),
        ));
    }

    fn time_left(&self) -> String {
        let rate = self.processed as f64 / self.started.elapsed().as_secs_f64().max(0.001);
        if rate <= 0.0 {
            return "?".to_string();
        }
        let remaining = self.total.saturating_sub(self.processed) as f64;
        fmt_dur(Duration::from_secs_f64((remaining / rate).min(1e8)))
    }
}

pub(super) fn emit_stats(stage: &Stage, ctx: &JobContext) {
    if let Ok(stat) =
        db::pipeline::stage_stat(&ctx.state.db, stage.short, stage.key, stage.subject_kind)
    {
        ctx.state
            .events
            .publish(ServerEvent::PipelineStats { stages: vec![stat] });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::pipeline::dispatcher::test_support::{log_lines, process_ok, test_stage};
    use crate::test_support;

    #[test]
    fn fmt_dur_scales_units() {
        assert_eq!(fmt_dur(Duration::from_millis(820)), "820 ms");
        assert_eq!(fmt_dur(Duration::from_millis(999)), "999 ms");
        assert_eq!(fmt_dur(Duration::from_millis(4300)), "4.3 s");
        assert_eq!(fmt_dur(Duration::from_secs(59)), "59.0 s");
        assert_eq!(fmt_dur(Duration::from_secs(125)), "2 min 05 s");
        assert_eq!(fmt_dur(Duration::from_secs(3600 + 7 * 60)), "1 h 07 min");
    }

    #[test]
    fn fmt_dur_boundaries() {
        // Exact one-second and one-minute boundaries flip units.
        assert_eq!(fmt_dur(Duration::from_secs(1)), "1.0 s");
        assert_eq!(fmt_dur(Duration::from_secs(60)), "1 min 00 s");
        assert_eq!(fmt_dur(Duration::from_secs(3600)), "1 h 00 min");
    }

    fn result(error: Option<&str>) -> TaskResult {
        TaskResult {
            id: "f1".into(),
            error: error.map(str::to_string),
            duration_ms: 5,
        }
    }

    #[test]
    fn a_progress_line_waits_out_the_throttle() {
        let state = test_support::test_state();
        let ctx = JobContext::for_test(state.clone());
        let stage = test_stage(process_ok);
        let mut rx = state.events.subscribe();
        let mut progress = Progress::of(&stage, &ctx, 10);
        let due = progress.logged_at + LOG_EVERY_MS;

        progress.log_at(due - 1);
        assert!(log_lines(&mut rx).is_empty());

        progress.log_at(due);
        progress.log_at(due + 1);
        assert_eq!(log_lines(&mut rx).len(), 1);
    }

    #[test]
    fn a_progress_line_guesses_the_time_left_once_something_is_done() {
        let state = test_support::test_state();
        let ctx = JobContext::for_test(state.clone());
        let stage = test_stage(process_ok);
        let mut rx = state.events.subscribe();
        let mut progress = Progress::of(&stage, &ctx, 10);
        progress.started = Instant::now() - Duration::from_secs(8);

        progress.log_at(progress.logged_at + LOG_EVERY_MS);
        progress.record(&[
            result(None),
            result(Some("boom")),
            result(None),
            result(None),
        ]);
        progress.log_at(progress.logged_at + LOG_EVERY_MS);

        let lines = log_lines(&mut rx);
        assert!(
            lines[0].starts_with("teststage: 0/10, 0 failed · 8."),
            "{lines:?}"
        );
        assert!(lines[0].ends_with("~? left"), "{lines:?}");
        assert!(lines[1].contains("4/10, 1 failed"), "{lines:?}");
        assert!(lines[1].contains("~12."), "{lines:?}");
    }

    #[test]
    fn stage_stats_are_pushed_at_most_once_a_second() {
        let state = test_support::test_state();
        let ctx = JobContext::for_test(state.clone());
        let stage = test_stage(process_ok);
        let mut rx = state.events.subscribe();
        let mut progress = Progress::of(&stage, &ctx, 1);
        progress.stats_sent_at = 5_000;

        progress.send_stats_at(5_999);
        assert!(rx.try_recv().is_err());

        progress.send_stats_at(6_000);
        progress.send_stats_at(6_001);
        assert!(rx.try_recv().is_ok());
        assert!(rx.try_recv().is_err());
    }

    #[test]
    fn emit_stats_publishes_stage_counts_from_the_ledger() {
        let state = test_support::test_state();
        let ctx = JobContext::for_test(state.clone());
        // One pending + one failed ledger task for the stage.
        db::pipeline::enqueue(&state.db, "teststage", "file", "a", 0, now_ms()).unwrap();
        test_support::seed_task(&state, "teststage", "file", "b", "failed", Some("x"));
        // Subscribe first: publish is a no-op with zero subscribers.
        let mut rx = state.events.subscribe();
        emit_stats(&test_stage(process_ok), &ctx);
        let env = rx.try_recv().expect("pipeline.stats event published");
        let msg = env.payload_unrouted();
        assert!(msg.contains("pipeline.stats"), "event type: {msg}");
        assert!(msg.contains("teststage"));
        // The event carries the ledger's counts (camelCase single words unchanged).
        assert!(msg.contains("\"pending\":1"), "counts: {msg}");
        assert!(msg.contains("\"failed\":1"), "counts: {msg}");
    }
}
