//! Reading a season's episodes for detection: each episode's chapter titles
//! and, when fingerprinting, the fingerprint of its opening and ending, on a
//! bounded pool of workers that yields to live playback.

use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Mutex, PoisonError};
use std::thread;
use std::time::Duration;

use super::episode;
use super::fingerprint::{self, WindowFp};
use crate::infra::probe::{markers_from_chapters, probe_file};
use crate::model::{MarkerKind, MediaItem};
use crate::services::jobs::JobContext;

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
            self.yield_to_playback();
            if self.ctx.cancelled() {
                break;
            }
            let done = work(i);
            *slots[i].lock().unwrap_or_else(PoisonError::into_inner) = Some(done);
        }
    }

    /// Blocks while any playback session is live, logging the pause and the
    /// resume once each.
    pub(super) fn yield_to_playback(&self) {
        while !self.ctx.cancelled() && self.playing() {
            thread::sleep(Duration::from_secs(PAUSE_POLL_S));
        }
    }

    fn playing(&self) -> bool {
        let live = !self.ctx.state.playback.list().is_empty();
        if self.paused.swap(live, Ordering::Relaxed) != live {
            self.ctx.info(if live {
                "  ⏸ playback active - pausing (playback has priority)"
            } else {
                "  ▶ playback ended - resuming"
            });
        }
        live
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
    pool.yield_to_playback();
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
    use super::*;
    use crate::services::markers::test_support::someone_watches;
    use crate::test_support::test_state;

    #[test]
    fn a_live_session_holds_the_pool_until_it_ends() {
        let state = test_state();
        let ctx = JobContext::for_test(state.clone());
        let pool = Pool::new(&ctx, 1);
        someone_watches(&state);

        let held = (pool.playing(), pool.playing());
        state.playback.remove("watching");
        let freed = pool.playing();

        assert_eq!(held, (true, true));
        assert!(!freed);
        assert_eq!(pool.run(2, |i| i * 10), vec![0, 10]);
    }
}
