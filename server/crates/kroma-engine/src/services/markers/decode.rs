//! Reading a season's episodes for detection: each episode's chapter titles
//! and, when fingerprinting, the fingerprint of its opening and ending, on a
//! bounded pool of workers that gives way to live playback and to someone
//! browsing.

use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Mutex, PoisonError};
use std::thread;
use std::time::Duration;

use super::episode;
use super::fingerprint::{self, WindowFp};
use crate::infra::probe::{markers_from_chapters, probe_file};
use crate::model::{MarkerKind, MediaItem};
use crate::services::jobs::{now_ms, JobContext};
use crate::services::presence::anyone_there;

const PAUSE_POLL_S: u64 = 4;

#[derive(Default)]
pub(super) struct EpData {
    pub(super) chapters: Vec<(MarkerKind, u64, u64)>,
    pub(super) duration_ms: Option<u64>,
    pub(super) start: Option<WindowFp>,
    pub(super) end: Option<WindowFp>,
    pub(super) error: Option<anyhow::Error>,
}

#[derive(Clone, Copy)]
pub(super) struct Plan {
    pub(super) fingerprinting: bool,
    pub(super) pictures: bool,
    pub(super) ffprobe: bool,
    pub(super) workers: usize,
}

/// A bounded set of workers for one season's heavy reads, that waits while
/// anyone is watching.
pub(super) struct Pool<'a> {
    pub(super) ctx: &'a JobContext,
    workers: usize,
    paused: AtomicBool,
}

impl<'a> Pool<'a> {
    pub(super) fn new(ctx: &'a JobContext, workers: usize) -> Self {
        Self {
            ctx,
            workers,
            paused: AtomicBool::new(false),
        }
    }

    /// Runs `work` for every index below `count`, each after playback has
    /// stopped, and returns the results in index order; an index the pass never
    /// reached, because the job was cancelled, holds the default.
    pub(super) fn run<T: Default + Send>(
        &self,
        count: usize,
        work: impl Fn(usize) -> T + Sync,
    ) -> Vec<T> {
        let next = AtomicUsize::new(0);
        let slots: Vec<Mutex<Option<T>>> = (0..count).map(|_| Mutex::new(None)).collect();
        thread::scope(|scope| {
            for _ in 0..self.workers.min(count) {
                scope.spawn(|| self.drain(&next, &slots, &work));
            }
        });
        slots
            .into_iter()
            .map(|m| {
                m.into_inner()
                    .unwrap_or_else(PoisonError::into_inner)
                    .unwrap_or_default()
            })
            .collect()
    }

    fn drain<T>(&self, next: &AtomicUsize, slots: &[Mutex<Option<T>>], work: &impl Fn(usize) -> T) {
        loop {
            let i = next.fetch_add(1, Ordering::Relaxed);
            if i >= slots.len() || self.ctx.cancelled() {
                break;
            }
            self.give_way();
            if self.ctx.cancelled() {
                break;
            }
            let done = work(i);
            *slots[i].lock().unwrap_or_else(PoisonError::into_inner) = Some(done);
        }
    }

    /// Blocks while any playback session is live or someone browses, logging
    /// the pause and the resume once each.
    pub(super) fn give_way(&self) {
        while !self.ctx.cancelled() && self.someone_there() {
            thread::sleep(Duration::from_secs(PAUSE_POLL_S));
        }
    }

    fn someone_there(&self) -> bool {
        let there = anyone_there(&self.ctx.state, now_ms());
        if self.paused.swap(there, Ordering::Relaxed) != there {
            self.ctx.info(if there {
                "  ⏸ someone is watching or browsing - pausing (they have priority)"
            } else {
                "  ▶ nobody is watching or browsing - resuming"
            });
        }
        there
    }
}

/// Reads every episode of `eps` as `plan` says, in their order, on `pool`.
pub(super) fn parallel_decode(pool: &Pool, eps: &[&MediaItem], plan: Plan) -> Vec<EpData> {
    pool.run(eps.len(), |i| decode_one(pool, plan, eps[i]))
}

fn decode_one(pool: &Pool, plan: Plan, e: &MediaItem) -> EpData {
    let path = Path::new(e.abs_path.as_deref().unwrap_or_default());
    let probed = probe_file(path, plan.ffprobe).unwrap_or_default();
    let duration_ms = probed.duration_ms.or(e.duration_ms);
    let chapters = markers_from_chapters(&probed.chapters, duration_ms);
    if !plan.fingerprinting {
        return EpData {
            chapters,
            duration_ms,
            ..EpData::default()
        };
    }
    let duration_s = duration_ms.unwrap_or(0) as f64 / 1000.0;
    let start = fingerprint::fingerprint_window(path, episode::intro_window(duration_s));
    pool.give_way();
    let end = fingerprint::fingerprint_window(path, episode::credits_window(duration_s));
    match (start, end) {
        (Ok(start), Ok(end)) => EpData {
            chapters,
            duration_ms,
            start: Some(start),
            end: Some(end),
            error: None,
        },
        (Err(err), _) | (_, Err(err)) => EpData {
            error: Some(err.context(path.display().to_string())),
            ..EpData::default()
        },
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use tokio::sync::broadcast::Receiver;

    use super::*;
    use crate::infra::events::Envelope;
    use crate::services::jobs::RunHandle;
    use crate::services::markers::test_support::someone_watches;
    use crate::test_support::test_state;

    fn logged(rx: &mut Receiver<Envelope>) -> Vec<String> {
        std::iter::from_fn(|| rx.try_recv().ok())
            .filter_map(|env| serde_json::from_str::<serde_json::Value>(env.payload_unrouted()).ok())
            .filter_map(|event| event["message"].as_str().map(str::to_string))
            .collect()
    }

    #[test]
    fn a_live_session_holds_the_pool_until_it_ends() {
        let state = test_state();
        let ctx = JobContext::for_test(state.clone());
        let pool = Pool::new(&ctx, 1);
        someone_watches(&state);
        let mut rx = state.events.subscribe();

        let held = (pool.someone_there(), pool.someone_there());
        state.playback.remove("watching");
        let freed = pool.someone_there();

        assert_eq!(held, (true, true));
        assert!(!freed);
        assert_eq!(
            logged(&mut rx),
            [
                "  ⏸ someone is watching or browsing - pausing (they have priority)",
                "  ▶ nobody is watching or browsing - resuming",
            ]
        );
        assert_eq!(pool.run(2, |i| i * 10), vec![0, 10]);
    }

    #[test]
    fn a_cancelled_pass_does_not_wait_for_someone_browsing() {
        let state = test_state();
        let handle = Arc::new(RunHandle::new("r".into(), "k".into()));
        let ctx = JobContext::from_handle(state.clone(), handle.clone());
        let pool = Pool::new(&ctx, 1);
        state.presence.seen(now_ms());
        handle.request_cancel();
        let mut rx = state.events.subscribe();

        pool.give_way();

        assert!(logged(&mut rx).is_empty());
    }

    #[test]
    fn someone_browsing_holds_the_pool() {
        let state = test_state();
        let ctx = JobContext::for_test(state.clone());
        let pool = Pool::new(&ctx, 1);

        state.presence.seen(now_ms());

        assert!(pool.someone_there());
    }
}
